import UIKit
import WebKit

/// Downloads by WebKit, steered by the logic's list of downloads (ios/core/electron/downloads.ts).
@MainActor
final class Downloads: NSObject, WKDownloadDelegate {
    private final class Item {
        let id: Int
        let profile: String
        weak var page: Page?
        var view: Int?
        var download: WKDownload?
        var file: URL?
        var path = ""
        var ask = false
        var resume: Data?
        var paused = false
        var received: Int64 = 0
        var total: Int64 = 0
        var accepted: ((URL?) -> Void)?
        init(_ id: Int, _ profile: String) {
            self.id = id
            self.profile = profile
        }
    }

    private unowned var browser: Browser!
    private var core: CoreRuntime { browser.core }
    private var items: [Int: Item] = [:]
    private var next = 1
    private var timer: Timer?
    /// A web view for downloads that belong to no page.
    private var hidden: [String: WKWebView] = [:]

    func install(on browser: Browser) {
        self.browser = browser
        core.mainNotice("download.start") { [self] args in
            guard let url = URL(string: args.string("url")) else { return }
            let page = (args["view"] as? NSNumber).flatMap { browser.pages[$0.intValue] }
            let profile = args.string("profile")
            source(page, profile).startDownload(using: URLRequest(url: url)) { [weak self] download in self?.add(download, page: page, profile: profile) }
        }
        core.mainNotice("download.accept") { [self] args in
            guard let item = items[args.int("id")], let accepted = item.accepted else { return }
            item.accepted = nil
            item.path = args.string("path")
            item.ask = args.bool("ask")
            // No place was given: the logic does not want this file.
            guard !item.path.isEmpty else {
                items[item.id] = nil
                return accepted(nil)
            }
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent("download-\(UUID().uuidString)")
            try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            item.file = folder.appendingPathComponent("file")
            accepted(item.file)
            watch()
        }
        core.mainNotice("download.pause") { [self] args in
            guard let item = items[args.int("id")], let download = item.download else { return }
            item.paused = true
            download.cancel { [self] data in
                MainActor.assumeIsolated {
                    item.resume = data
                    item.download = nil
                    report(item)
                }
            }
        }
        core.mainNotice("download.resume") { [self] args in
            guard let item = items[args.int("id")] else { return }
            guard let data = item.resume else { return end(item, "interrupted") }
            item.resume = nil
            source(item.page, item.profile).resumeDownload(fromResumeData: data) { [self] download in
                item.paused = false
                item.download = download
                download.delegate = self
                report(item)
                watch()
            }
        }
        core.mainNotice("download.cancel") { [self] args in
            guard let item = items[args.int("id")] else { return }
            item.download?.delegate = nil
            item.download?.cancel { _ in }
            end(item, "cancelled")
        }
    }

    private func source(_ page: Page?, _ profile: String) -> WKWebView {
        if let page, !page.closed { return page.web }
        if let web = hidden[profile] { return web }
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = browser.profiles.store(profile)
        let web = WKWebView(frame: .zero, configuration: configuration)
        hidden[profile] = web
        return web
    }

    func add(_ download: WKDownload, page: Page?, profile: String? = nil) {
        let item = Item(next, profile ?? page?.profile ?? "")
        next += 1
        item.page = page
        item.view = page?.id
        item.download = download
        items[item.id] = item
        download.delegate = self
    }

    private func item(_ download: WKDownload) -> Item? { items.values.first { $0.download === download } }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping @MainActor (URL?) -> Void) {
        guard let item = item(download) else { return completionHandler(nil) }
        // A download that goes on is already in the list.
        if let file = item.file { return completionHandler(file) }
        item.total = max(0, response.expectedContentLength)
        item.accepted = completionHandler
        core.send("download.new", ["id": item.id, "profile": item.profile, "view": item.view as Any? ?? NSNull(), "url": response.url?.absoluteString ?? download.originalRequest?.url?.absoluteString ?? "", "filename": suggestedFilename, "mime": response.mimeType ?? "", "total": item.total])
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let item = item(download), let file = item.file else { return }
        do {
            let place = try Files.shared.url(item.path)
            let files = FileManager.default
            try files.createDirectory(at: place.deletingLastPathComponent(), withIntermediateDirectories: true)
            _ = try? files.removeItem(at: place)
            try files.moveItem(at: file, to: place)
            end(item, "completed")
            if item.ask { browser.presenter.export(place) { _ in } }
        } catch {
            end(item, "interrupted")
        }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        guard let item = item(download) else { return }
        // Nobody was asked yet, so there is nothing in the list to mark.
        if item.file == nil, item.accepted == nil { return items[item.id] = nil }
        if item.paused { return }
        item.download = nil
        guard let resumeData else { return end(item, "interrupted") }
        item.resume = resumeData
        report(item, interrupted: true)
    }

    func download(_ download: WKDownload, didReceive challenge: URLAuthenticationChallenge, completionHandler: @escaping @MainActor (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
        completionHandler(.performDefaultHandling, nil)
    }

    private func report(_ item: Item, interrupted: Bool = false) {
        if let progress = item.download?.progress {
            item.received = max(item.received, progress.completedUnitCount)
            if progress.totalUnitCount > 0 { item.total = progress.totalUnitCount }
        }
        core.send("download.progress", ["id": item.id, "received": item.received, "total": item.total, "paused": item.paused, "resumable": item.resume != nil || item.download != nil, "interrupted": interrupted])
    }

    private func end(_ item: Item, _ state: String) {
        if state == "completed" { report(item) }
        items[item.id] = nil
        if let folder = item.file?.deletingLastPathComponent() { try? FileManager.default.removeItem(at: folder) }
        core.send("download.done", ["id": item.id, "state": state, "path": item.path])
    }

    private func watch() {
        guard timer == nil else { return }
        timer = Timer.scheduledTimer(withTimeInterval: 0.4, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self else { return }
                let active = self.items.values.filter { $0.download != nil && $0.file != nil && !$0.paused }
                active.forEach { self.report($0) }
                if active.isEmpty {
                    self.timer?.invalidate()
                    self.timer = nil
                }
            }
        }
    }
}
