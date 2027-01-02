import PhotosUI
import QuickLook
import UIKit
import UniformTypeIdentifiers

/// The system's own screens: questions, pickers, sharing, viewing files.
@MainActor
final class Presenter: NSObject {
    /// A picture another app gave to the assistant; it is used once.
    var shared: Data?
    private var documents: (([URL]) -> Void)?
    private var exported: ((Bool) -> Void)?
    private var photo: ((Data?) -> Void)?
    private var previewed: URL?

    private var top: UIViewController? {
        let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first { $0.activationState != .unattached }
        var controller = (scene?.keyWindow ?? scene?.windows.first)?.rootViewController
        while let next = controller?.presentedViewController, !next.isBeingDismissed { controller = next }
        return controller
    }

    func present(_ controller: UIViewController, tries: Int = 0) {
        guard let top, top.view.window != nil, !top.isBeingPresented, !top.isBeingDismissed else {
            // Something is just opening or closing; iOS would drop this one.
            if tries < 100 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [self] in present(controller, tries: tries + 1) } }
            return
        }
        controller.popoverPresentationController?.sourceView = top.view
        controller.popoverPresentationController?.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.maxY, width: 0, height: 0)
        top.present(controller, animated: true)
    }

    func install(on core: CoreRuntime) {
        core.mainAnswerLater("dialog.ask") { [self] args, done in
            ask(title: args.string("message"), message: args.string("detail"), buttons: args["buttons"] as? [String] ?? [Strings.text("ok")], cancel: args.int("cancelId"), stop: nil) { done(.success($0)) }
        }
        core.mainAnswerLater("dialog.open") { [self] args, done in
            open(folder: args.bool("folder"), extensions: args["extensions"] as? [String] ?? []) { done(.success($0)) }
        }
        core.mainAnswerLater("picture.take") { [self] _, done in takePicture { done(.success($0.map { ["data": $0.base64EncodedString()] })) } }
        core.mainAnswerLater("system.openPath") { [self] args, done in
            do {
                try view(args.string("path"))
                done(.success(nil))
            } catch {
                done(.failure(error))
            }
        }
        core.mainNotice("system.showInFiles") { [self] args in
            let path = args.string("path")
            try? view(String(path[..<(path.lastIndex(of: "/") ?? path.startIndex)]))
        }
        Files.shared.export = { [weak self] file, done in MainActor.assumeIsolated { self?.export(file, done) } }
    }

    // MARK: questions

    func ask(title: String, message: String, buttons: [String], cancel: Int, stop: (() -> Void)?, _ done: @escaping (Int) -> Void) {
        let alert = UIAlertController(title: title, message: message.isEmpty ? nil : String(message.prefix(4000)), preferredStyle: .alert)
        for (i, label) in buttons.enumerated() {
            alert.addAction(UIAlertAction(title: label, style: i == cancel && buttons.count > 1 ? .cancel : .default) { _ in done(i) })
        }
        if let stop {
            alert.addAction(UIAlertAction(title: Strings.text("stopAsking"), style: .destructive) { _ in
                stop()
                done(cancel)
            })
        }
        present(alert)
    }

    func prompt(title: String, message: String, text: String, _ done: @escaping (String?) -> Void) {
        let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
        alert.addTextField { $0.text = text }
        alert.addAction(UIAlertAction(title: Strings.text("cancel"), style: .cancel) { _ in done(nil) })
        alert.addAction(UIAlertAction(title: Strings.text("ok"), style: .default) { _ in done(alert.textFields?.first?.text ?? "") })
        present(alert)
    }

    /// For sites that ask for a name and a password before their first page.
    func signIn(host: String, _ done: @escaping (String?, String?) -> Void) {
        let alert = UIAlertController(title: host, message: Strings.text("signIn"), preferredStyle: .alert)
        alert.addTextField {
            $0.placeholder = Strings.text("userName")
            $0.textContentType = .username
            $0.autocapitalizationType = .none
        }
        alert.addTextField {
            $0.placeholder = Strings.text("password")
            $0.textContentType = .password
            $0.isSecureTextEntry = true
        }
        alert.addAction(UIAlertAction(title: Strings.text("cancel"), style: .cancel) { _ in done(nil, nil) })
        alert.addAction(UIAlertAction(title: Strings.text("ok"), style: .default) { _ in done(alert.textFields?[0].text ?? "", alert.textFields?[1].text ?? "") })
        present(alert)
    }

    /// A list of things to do, from the bottom of the screen.
    private func choose(_ title: String, _ items: [(String, () -> Void)], cancelled: @escaping () -> Void) {
        let sheet = UIAlertController(title: title, message: nil, preferredStyle: .actionSheet)
        for (label, action) in items { sheet.addAction(UIAlertAction(title: label, style: .default) { _ in action() }) }
        sheet.addAction(UIAlertAction(title: Strings.text("cancel"), style: .cancel) { _ in cancelled() })
        present(sheet)
    }

    // MARK: files

    func share(_ items: [Any]) { present(UIActivityViewController(activityItems: items, applicationActivities: nil)) }

    func export(_ file: URL, _ done: @escaping (Bool) -> Void) {
        let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
        picker.delegate = self
        exported = done
        present(picker)
    }

    private func open(folder: Bool, extensions: [String], _ done: @escaping ([String]) -> Void) {
        let types = folder ? [UTType.folder] : extensions.compactMap { $0 == "*" ? nil : UTType(filenameExtension: $0) }
        let fromFiles = { [self] in
            let picker = UIDocumentPickerViewController(forOpeningContentTypes: types.isEmpty ? [.item] : types, asCopy: !folder)
            picker.delegate = self
            documents = { urls in
                done(urls.compactMap { url in folder ? try? Files.shared.keepFolder(url) : Self.takeIn(url) })
            }
            present(picker)
        }
        // Pictures and videos are in Photos more often than in Files.
        guard !types.isEmpty, types.allSatisfy({ $0.conforms(to: .image) || $0.conforms(to: .movie) }) else { return fromFiles() }
        choose(Strings.text("pickTitle"), [
            (Strings.text("pictureLibrary"), { [self] in
                pickPhoto(videos: types.contains { $0.conforms(to: .movie) }) { url in done(url.flatMap { Self.takeIn($0) }.map { [$0] } ?? []) }
            }),
            (Strings.text("pickFiles"), fromFiles),
        ]) { done([]) }
    }

    /// Moves a file into the app's temporary folder, under a path the logic can use.
    private static func takeIn(_ url: URL) -> String? {
        let folder = "picked-\(UUID().uuidString)"
        let to = FileManager.default.temporaryDirectory.appendingPathComponent(folder)
        do {
            try FileManager.default.createDirectory(at: to, withIntermediateDirectories: true)
            try FileManager.default.copyItem(at: url, to: to.appendingPathComponent(url.lastPathComponent))
            return "/tmp/\(folder)/\(url.lastPathComponent)"
        } catch {
            return nil
        }
    }

    private func view(_ path: String) throws {
        let url = try Files.shared.url(path)
        guard FileManager.default.fileExists(atPath: url.path) else { throw HostError("The file is no longer there", code: "ENOENT") }
        if (try? url.resourceValues(forKeys: [.isDirectoryKey]))?.isDirectory == true {
            // The Files app opens at Aether's own folder.
            if let files = URL(string: "shareddocuments://" + (url.path.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? "")) { UIApplication.shared.open(files) }
            return
        }
        previewed = url
        let viewer = QLPreviewController()
        viewer.dataSource = self
        present(viewer)
    }

    // MARK: a picture for the assistant

    private func takePicture(_ done: @escaping (Data?) -> Void) {
        if let data = shared {
            shared = nil
            return done(data)
        }
        var items: [(String, () -> Void)] = []
        if let page = Browser.shared.shown {
            items.append((Strings.text("picturePage"), {
                page.web.takeSnapshot(with: nil) { image, _ in done(image?.pngData()) }
            }))
        }
        items.append((Strings.text("pictureLibrary"), { [self] in
            pickPhoto(videos: false) { url in done(url.flatMap { try? Data(contentsOf: $0) }.flatMap { UIImage(data: $0) }?.pngData()) }
        }))
        if UIImagePickerController.isSourceTypeAvailable(.camera) {
            items.append((Strings.text("pictureCamera"), { [self] in
                let camera = UIImagePickerController()
                camera.sourceType = .camera
                camera.delegate = self
                photo = done
                present(camera)
            }))
        }
        choose(Strings.text("pictureTitle"), items) { done(nil) }
    }

    private var picked: ((URL?) -> Void)?
    private func pickPhoto(videos: Bool, _ done: @escaping (URL?) -> Void) {
        // The system's picker shows Photos itself; Aether gets only what the user picks.
        var configuration = PHPickerConfiguration()
        configuration.filter = videos ? .any(of: [.images, .videos]) : .images
        configuration.preferredAssetRepresentationMode = .compatible
        let picker = PHPickerViewController(configuration: configuration)
        picker.delegate = self
        picked = done
        present(picker)
    }
}

extension Presenter: UIDocumentPickerDelegate, PHPickerViewControllerDelegate, UIImagePickerControllerDelegate, UINavigationControllerDelegate, QLPreviewControllerDataSource {
    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        let (open, export) = (documents, exported)
        (documents, exported) = (nil, nil)
        open?(urls)
        export?(!urls.isEmpty)
    }
    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { documentPicker(controller, didPickDocumentsAt: []) }

    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        let done = picked
        picked = nil
        guard let provider = results.first?.itemProvider else { done?(nil); return }
        let type = provider.hasItemConformingToTypeIdentifier(UTType.movie.identifier) ? UTType.movie : UTType.image
        provider.loadFileRepresentation(forTypeIdentifier: type.identifier) { url, _ in
            // The file is gone as soon as this block ends.
            let copy = url.flatMap { url -> URL? in
                let to = FileManager.default.temporaryDirectory.appendingPathComponent("photo-\(UUID().uuidString.prefix(8)).\(url.pathExtension)")
                return (try? FileManager.default.copyItem(at: url, to: to)) == nil ? nil : to
            }
            DispatchQueue.main.async { done?(copy) }
        }
    }

    func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
        picker.dismiss(animated: true)
        let done = photo
        photo = nil
        done?((info[.originalImage] as? UIImage)?.jpegData(compressionQuality: 0.9))
    }
    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
        picker.dismiss(animated: true)
        photo?(nil)
        photo = nil
    }

    func numberOfPreviewItems(in controller: QLPreviewController) -> Int { previewed == nil ? 0 : 1 }
    func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> any QLPreviewItem { (previewed ?? URL(fileURLWithPath: "/")) as NSURL }
}
