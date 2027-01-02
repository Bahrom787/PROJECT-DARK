import Foundation

/// fetch for the logic (AI services, sync, lists, weather). Certificates are checked by iOS and
/// there is no way around it.
final class Network: NSObject, URLSessionDataDelegate {
    private struct Running {
        let id: Int
        let request: URLRequest
        let refuseRedirects: Bool
        var redirected = false
        var tries = 0
        var answered = false
    }

    private let core: CoreRuntime
    private let queue = OperationQueue()
    private var session: URLSession!
    /// Both only used on `queue`.
    private var running: [Int: Running] = [:]
    private var tasks: [Int: URLSessionDataTask] = [:]
    private let secrets = ["authorization", "x-api-key", "x-goog-api-key", "api-key", "cookie"]

    init(core: CoreRuntime) {
        self.core = core
        super.init()
        queue.maxConcurrentOperationCount = 1
        let settings = URLSessionConfiguration.ephemeral
        settings.httpShouldSetCookies = false
        settings.httpCookieAcceptPolicy = .never
        settings.urlCache = nil
        // A model may think for minutes before its first word; the logic has its own limits.
        settings.timeoutIntervalForRequest = 900
        session = URLSession(configuration: settings, delegate: self, delegateQueue: queue)
    }

    func install(cookies: @escaping @MainActor (_ profile: String, _ url: URL, _ done: @escaping ([HTTPCookie]) -> Void) -> Void) {
        core.notice("net.start") { [self] args in
            let id = args.int("id")
            guard let url = URL(string: args.string("url")), url.scheme == "https" || url.scheme == "http" else {
                return core.send("net.error", ["id": id, "code": NSURLErrorUnsupportedURL, "description": "Not a web address"])
            }
            var request = URLRequest(url: url)
            request.httpMethod = args.string("method")
            for (name, value) in args["headers"] as? [String: String] ?? [:] { request.setValue(value, forHTTPHeaderField: name) }
            if let body = args["body"] as? String { request.httpBody = Data(body.utf8) }
            let begin = { [self] (request: URLRequest) in
                queue.addOperation { [self] in begin(Running(id: id, request: request, refuseRedirects: args.string("redirect") == "error")) }
            }
            guard args["profile"] is String else { return begin(request) }
            DispatchQueue.main.async { [request] in
                MainActor.assumeIsolated {
                    cookies(args.string("profile"), url) { found in
                        var request = request
                        for (name, value) in HTTPCookie.requestHeaderFields(with: found) { request.setValue(value, forHTTPHeaderField: name) }
                        request.setValue(Browser.userAgent, forHTTPHeaderField: "User-Agent")
                        begin(request)
                    }
                }
            }
        }
        core.notice("net.cancel") { [self] args in
            let id = args.int("id")
            queue.addOperation { [self] in
                guard let task = tasks.removeValue(forKey: id) else { return }
                running[task.taskIdentifier] = nil
                task.cancel()
            }
        }
    }

    private func begin(_ entry: Running) {
        let task = session.dataTask(with: entry.request)
        running[task.taskIdentifier] = entry
        tasks[entry.id] = task
        task.resume()
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        guard let entry = running[task.taskIdentifier] else { return completionHandler(nil) }
        let from = response.url, to = request.url
        // A key goes only to the server it was saved for, and never onto an unprotected connection.
        if entry.refuseRedirects || (from?.scheme == "https" && to?.scheme != "https") {
            running[task.taskIdentifier]?.redirected = true
            completionHandler(nil)
            task.cancel()
            return
        }
        var request = request
        if from?.host != to?.host || from?.port != to?.port || from?.scheme != to?.scheme {
            for name in secrets { request.setValue(nil, forHTTPHeaderField: name) }
        }
        completionHandler(request)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse, completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        guard let entry = running[dataTask.taskIdentifier], let http = response as? HTTPURLResponse else { return completionHandler(.cancel) }
        if entry.redirected { return completionHandler(.cancel) }
        running[dataTask.taskIdentifier]?.answered = true
        var headers: [String: String] = [:]
        for (name, value) in http.allHeaderFields { headers["\(name)".lowercased()] = "\(value)" }
        core.send("net.response", ["id": entry.id, "status": http.statusCode, "statusText": HTTPURLResponse.localizedString(forStatusCode: http.statusCode), "url": http.url?.absoluteString ?? "", "headers": headers])
        completionHandler(.allow)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        guard let entry = running[dataTask.taskIdentifier] else { return }
        core.send("net.data", ["id": entry.id, "data": data.base64EncodedString()])
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard var entry = running.removeValue(forKey: task.taskIdentifier) else { return }
        tasks[entry.id] = nil
        guard let error = error as NSError? else { return core.send("net.end", ["id": entry.id]) }
        // While iOS asks whether Aether may reach devices at home, the first try fails.
        if !entry.answered, !entry.redirected, entry.tries < 4, error.code == NSURLErrorNotConnectedToInternet, Self.isHome(entry.request.url?.host ?? "") {
            entry.tries += 1
            DispatchQueue.global().asyncAfter(deadline: .now() + 2) { [self] in queue.addOperation { [self] in begin(entry) } }
            return
        }
        core.send("net.error", ["id": entry.id, "code": error.code, "redirect": entry.redirected, "description": error.localizedDescription])
    }

    /// Names and addresses of the user's own network.
    static func isHome(_ host: String) -> Bool {
        if host.hasSuffix(".local") || !host.contains(".") { return host != "localhost" }
        let parts = host.split(separator: ".").compactMap { UInt8($0) }
        guard parts.count == 4 else { return false }
        return parts[0] == 10 || (parts[0] == 192 && parts[1] == 168) || (parts[0] == 172 && (16...31).contains(parts[1])) || (parts[0] == 169 && parts[1] == 254)
    }
}
