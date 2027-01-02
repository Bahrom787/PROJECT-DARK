import Foundation
import WebKit

/// Serves aether:// — Aether's own pages and the user's wallpapers — to Aether's own pages only.
/// The counterpart of src/main/protocol.ts.
@MainActor
final class AetherScheme: NSObject, WKURLSchemeHandler {
    private static let types = [
        "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "mjs": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8",
        "json": "application/json", "svg": "image/svg+xml", "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp", "gif": "image/gif",
        "avif": "image/avif", "mp4": "video/mp4", "mov": "video/quicktime", "webm": "video/webm", "woff2": "font/woff2", "woff": "font/woff", "ico": "image/x-icon", "wasm": "application/wasm",
    ]
    /// The same rules as INTERNAL_CSP on the desktop.
    private static func policy(_ frames: String) -> String {
        [
            "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https: http: aether:", "media-src 'self' blob: aether:",
            "font-src 'self' data:", "connect-src 'self' aether:", "worker-src 'self' blob:", "frame-ancestors 'none'", "frame-src \(frames)", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
        ].joined(separator: "; ")
    }
    private static let previewPolicy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; sandbox allow-scripts allow-modals"
    private static let previewPage = "<!doctype html><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><script>addEventListener('message',function(e){if(e.source!==parent||!e.data||typeof e.data.html!=='string')return;document.open();document.write(e.data.html);document.close();});parent.postMessage({ready:true},'*');</script>"

    /// True in the view that shows the browser's own interface; no other view gets it.
    private let isInterface: Bool
    private let web = Bundle.main.bundleURL.appendingPathComponent("build/web")
    private let wallpapers = Files.shared.data.appendingPathComponent("wallpapers")
    private var open = Set<ObjectIdentifier>()

    init(isInterface: Bool) { self.isInterface = isInterface }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        open.insert(ObjectIdentifier(task))
        guard let url = task.request.url, let host = url.host else { return answer(task, 404, "text/plain", Data()) }
        // A website can name these addresses too; it gets nothing for them.
        guard task.request.mainDocumentURL?.scheme == "aether" else { return answer(task, 403, "text/plain", Data()) }
        switch host {
        case "media": serve(task, join(wallpapers, url.path))
        case "preview": answer(task, 200, Self.types["html"]!, Data(Self.previewPage.utf8), ["Content-Security-Policy": Self.previewPolicy])
        case "ui" where !isInterface: answer(task, 403, "text/plain", Data())
        default:
            if url.path.isEmpty || url.path == "/" || url.path.hasSuffix(".html") {
                let page = web.appendingPathComponent(host == "ui" ? "ui.html" : "internal.html")
                serve(task, page, ["Content-Security-Policy": Self.policy(host == "code" ? "aether://preview" : "'none'"), "Cache-Control": "no-store"])
            } else {
                serve(task, join(web, url.path))
            }
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) { open.remove(ObjectIdentifier(task)) }

    /// A path inside a folder; nil for one that leads out of it.
    private func join(_ root: URL, _ path: String) -> URL? {
        let file = root.appendingPathComponent(path).standardizedFileURL
        return file.path.hasPrefix(root.standardizedFileURL.path + "/") ? file : nil
    }

    private func serve(_ task: WKURLSchemeTask, _ file: URL?, _ headers: [String: String] = [:]) {
        guard let file else { return answer(task, 403, "text/plain", Data()) }
        let type = Self.types[file.pathExtension.lowercased()] ?? "application/octet-stream"
        let range = task.request.value(forHTTPHeaderField: "Range")
        DispatchQueue.global(qos: .userInitiated).async {
            let data = try? Data(contentsOf: file, options: .mappedIfSafe)
            DispatchQueue.main.async { [self] in
                MainActor.assumeIsolated {
                    guard let data else { return answer(task, 404, "text/plain", Data()) }
                    // Video is read in pieces.
                    if let range, let match = range.wholeMatch(of: #/bytes=(\d+)-(\d*)/#), let from = Int(match.1), from < data.count {
                        let to = min(Int(match.2) ?? data.count - 1, data.count - 1)
                        guard to >= from else { return answer(task, 416, type, Data()) }
                        return answer(task, 206, type, data.subdata(in: from..<to + 1), headers.merging(["Content-Range": "bytes \(from)-\(to)/\(data.count)"]) { $1 })
                    }
                    answer(task, 200, type, data, headers)
                }
            }
        }
    }

    private func answer(_ task: WKURLSchemeTask, _ status: Int, _ type: String, _ data: Data, _ more: [String: String] = [:]) {
        // WebKit ends the app when a task it stopped is answered.
        guard open.remove(ObjectIdentifier(task)) != nil, let url = task.request.url else { return }
        var headers = ["Content-Type": type, "Content-Length": String(data.count), "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes"]
        headers.merge(more) { $1 }
        guard let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers) else { return }
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }
}
