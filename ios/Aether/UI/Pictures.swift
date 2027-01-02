import PDFKit
import UIKit
import Vision
import WebKit

/// Pictures for the logic: of pages, changed in size, read by text recognition; and text of PDFs.
final class Pictures {
    static let shared = Pictures()
    private let lock = NSLock()
    private var kept: [Int: UIImage] = [:]
    private var next = 1

    func install(on core: CoreRuntime) {
        core.answer("image.size") { args in
            guard let image = UIImage(data: args.bytes("data")), let size = Self.pixels(image) else { return nil }
            return ["width": Int(size.width), "height": Int(size.height)]
        }
        core.answer("image.read") { [self] args in try read(args) }
        core.answer("ocr.read") { try Self.recognize($0.bytes("data")) }
        core.answer("pdf.text") { args in
            guard let pdf = PDFDocument(data: args.bytes("data")) else { throw HostError("The PDF could not be read") }
            var text = ""
            let most = args.int("maxChars")
            for i in 0..<pdf.pageCount where text.count <= most { text += (pdf.page(at: i)?.string ?? "") + "\n\n" }
            return ["text": String(text.prefix(most + 1)), "pages": pdf.pageCount]
        }
    }

    private static func pixels(_ image: UIImage) -> CGSize? {
        let size = CGSize(width: image.size.width * image.scale, height: image.size.height * image.scale)
        return size.width > 0 && size.height > 0 ? size : nil
    }

    // MARK: of pages

    /// Keeps the picture for a moment: most are only compared or made small, here.
    @MainActor
    func capture(_ web: WKWebView, _ rect: CGRect?, _ done: @escaping (Args?) -> Void) {
        let configuration = WKSnapshotConfiguration()
        if let rect { configuration.rect = rect }
        web.takeSnapshot(with: configuration) { [self] image, _ in
            guard let image, image.size.width > 0 else { return done(nil) }
            let id = lock.withLock {
                defer { next += 1 }
                kept[next] = image
                if kept.count > 8 { kept.removeValue(forKey: kept.keys.min()!) }
                return next
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 30) { [self] in lock.withLock { _ = kept.removeValue(forKey: id) } }
            done(["capture": id, "width": image.size.width.rounded(), "height": image.size.height.rounded()])
        }
    }

    /// The whole page, however long it is.
    @MainActor
    func captureAll(_ web: WKWebView, _ done: @escaping CoreRuntime.Completion) {
        web.createPDF { result in
            DispatchQueue.global(qos: .userInitiated).async {
                done(Result {
                    guard let page = PDFDocument(data: try result.get())?.page(at: 0) else { throw HostError("No picture of the page") }
                    let size = page.bounds(for: .mediaBox).size
                    // A very long page gets fewer points, so that the picture fits into memory.
                    let scale = min(2, 30_000 / size.height, (60_000_000 / (size.width * size.height)).squareRoot())
                    let format = UIGraphicsImageRendererFormat()
                    format.scale = scale
                    format.opaque = true
                    let png = UIGraphicsImageRenderer(size: size, format: format).pngData { context in
                        UIColor.white.setFill()
                        context.fill(CGRect(origin: .zero, size: size))
                        context.cgContext.translateBy(x: 0, y: size.height)
                        context.cgContext.scaleBy(x: 1, y: -1)
                        page.draw(with: .mediaBox, to: context.cgContext)
                    }
                    return png.base64EncodedString()
                })
            }
        }
    }

    // MARK: changing

    private func source(_ args: Args) throws -> UIImage {
        guard let source = args["source"] as? Args else { throw HostError("No picture") }
        if source["capture"] != nil {
            guard let image = lock.withLock({ kept[source.int("capture")] }) else { throw HostError("The picture is no longer there") }
            return image
        }
        if source["pixels"] != nil {
            let width = source.int("width"), height = source.int("height"), data = source.bytes("pixels")
            guard width > 0, height > 0, data.count >= width * height * 4, let provider = CGDataProvider(data: data as CFData),
                  let image = CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: width * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: Self.bgra, provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
            else { throw HostError("Not a picture") }
            return UIImage(cgImage: image)
        }
        guard let image = UIImage(data: source.bytes("data")), let size = Self.pixels(image) else { throw HostError("Not a picture") }
        // Photos lie on their side with a note how to turn them; from here on they stand.
        guard image.imageOrientation != .up || image.scale != 1 else { return image }
        return Self.draw(size) { image.draw(in: CGRect(origin: .zero, size: size)) }
    }

    private static let bgra = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)

    private static func draw(_ size: CGSize, _ body: () -> Void) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.preferredRange = .standard
        return UIGraphicsImageRenderer(size: size, format: format).image { _ in body() }
    }

    private func read(_ args: Args) throws -> String {
        var image = try source(args)
        // Steps are in the picture's own measure: points for a page, where one is two or three pixels.
        var factor = image.scale
        var size = image.size
        for step in args["steps"] as? [Args] ?? [] {
            if let crop = step.rect("crop") {
                guard let cut = image.cgImage?.cropping(to: CGRect(x: crop.minX * factor, y: crop.minY * factor, width: crop.width * factor, height: crop.height * factor)) else { throw HostError("Nothing to cut out") }
                image = UIImage(cgImage: cut)
                size = crop.size
            } else if let to = step["resize"] as? Args {
                size = CGSize(width: to.double("width"), height: to.double("height"))
                image = Self.draw(size) { [image] in image.draw(in: CGRect(origin: .zero, size: size)) }
                factor = 1
            }
        }
        switch args.string("format") {
        case "jpeg": return (image.jpegData(compressionQuality: args.double("quality") / 100) ?? Data()).base64EncodedString()
        case "pixels":
            let width = Int(size.width), height = Int(size.height)
            var bytes = Data(count: width * height * 4)
            try bytes.withUnsafeMutableBytes { raw in
                guard let context = CGContext(data: raw.baseAddress, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: Self.bgra.rawValue), let cg = image.cgImage else { throw HostError("No picture") }
                context.draw(cg, in: CGRect(x: 0, y: 0, width: width, height: height))
            }
            return bytes.base64EncodedString()
        default: return (image.pngData() ?? Data()).base64EncodedString()
        }
    }

    // MARK: reading

    /// Text in a picture, read on this iPhone by iOS.
    private static func recognize(_ data: Data) throws -> [Args] {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.automaticallyDetectsLanguage = true
        let known = (try? request.supportedRecognitionLanguages()) ?? []
        request.recognitionLanguages = ["ru-RU", "en-US"].filter { known.contains($0) }
        try VNImageRequestHandler(data: data).perform([request])
        return (request.results ?? []).compactMap { line -> Args? in
            guard let best = line.topCandidates(1).first else { return nil }
            var words: [Args] = []
            for part in best.string.split(separator: " ") {
                let box = ((try? best.boundingBox(for: part.startIndex..<part.endIndex)) ?? nil)?.boundingBox ?? line.boundingBox
                // Vision counts from the bottom.
                words.append(["text": String(part), "box": ["x": clamp(box.minX), "y": clamp(1 - box.maxY), "width": clamp(box.width), "height": clamp(box.height)]])
            }
            return ["text": best.string, "words": words]
        }
    }
    private static func clamp(_ v: CGFloat) -> Double { Double(min(1, max(0, v))) }
}
