import Foundation
import Network

/// A small website and a small AI server on this device, so the tests need nobody else's.
final class LocalSite {
    static let port: UInt16 = 8765
    static let origin = "http://127.0.0.1:\(port)"
    private var listener: NWListener?

    func start() throws {
        let options = NWParameters.tcp
        options.allowLocalEndpointReuse = true
        let listener = try NWListener(using: options, on: NWEndpoint.Port(rawValue: Self.port)!)
        listener.newConnectionHandler = { [weak self] connection in
            connection.start(queue: .global())
            self?.read(connection, Data())
        }
        listener.start(queue: .global())
        self.listener = listener
    }
    func stop() { listener?.cancel() }

    private func read(_ connection: NWConnection, _ before: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 1 << 20) { [weak self] data, _, done, _ in
            let all = before + (data ?? Data())
            guard let self, let end = all.range(of: Data("\r\n\r\n".utf8)) else {
                if !done { self?.read(connection, all) } else { connection.cancel() }
                return
            }
            let head = String(decoding: all[..<end.lowerBound], as: UTF8.self)
            let length = head.split(separator: "\r\n").first { $0.lowercased().hasPrefix("content-length:") }.flatMap { Int($0.split(separator: ":")[1].trimmingCharacters(in: .whitespaces)) } ?? 0
            if all.count - end.upperBound < length, !done { return self.read(connection, all) }
            let path = String(head.split(separator: " ").dropFirst().first ?? "/")
            self.answer(connection, path)
        }
    }

    private func answer(_ connection: NWConnection, _ path: String) {
        let (type, body, more) = content(path)
        let status = type.isEmpty ? "404 Not Found" : "200 OK"
        let head = "HTTP/1.1 \(status)\r\nContent-Type: \(type.isEmpty ? "text/plain" : type)\r\nContent-Length: \(body.count)\r\n\(more)Connection: close\r\n\r\n"
        connection.send(content: Data(head.utf8) + body, completion: .contentProcessed { _ in connection.cancel() })
    }

    private func content(_ path: String) -> (String, Data, String) {
        let html = "text/html; charset=utf-8"
        switch path {
        case "/", "/lakes": return (html, Data(Self.article.utf8), "")
        case "/two": return (html, Data("<!doctype html><html lang=ru><meta name=viewport content='width=device-width'><title>Маршруты</title><body style='font:17px Georgia;padding:18px'><h1>Маршруты</h1><p>Три тропы от перевала.</p><a href='/lakes'>К озёрам</a>".utf8), "")
        case "/ask": return (html, Data("<!doctype html><title>Ask</title><script>window.answers=[];</script><body>Ask".utf8), "")
        case "/file": return ("application/octet-stream", Data("The contents of a file".utf8), "Content-Disposition: attachment; filename=\"notes.bin\"\r\n")
        case "/v1/models": return ("application/json", Data(#"{"data":[{"id":"demo-model"}]}"#.utf8), "")
        case "/v1/chat/completions":
            let words = ["Озёра ", "Чимгана ", "лучше ", "смотреть ", "**весной**: ", "вода ", "самая ", "прозрачная."]
            let events = words.map { "data: {\"choices\":[{\"delta\":{\"content\":\"\($0)\"}}]}\n\n" }.joined() + "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"stop\"}]}\n\ndata: [DONE]\n\n"
            return ("text/event-stream", Data(events.utf8), "")
        default: return ("", Data(), "")
        }
    }

    private static let article = """
    <!doctype html><html lang="ru"><head><meta name="viewport" content="width=device-width"><title>Горные озёра</title></head>
    <body style="font:17px/1.6 Georgia;margin:0;background:#fff;color:#222"><div style="height:220px;background:linear-gradient(160deg,#9ad,#357)"></div>
    <article style="padding:18px"><h1>Горные озёра Чимгана</h1><p>Путеводитель для тех, кто едет в горы весной. <a href="/two">Маршруты и стоянки</a></p>
    \(String(repeating: "<p>Весной вода в озёрах самая прозрачная, и тропы к ним уже открыты. Возьмите тёплую куртку, воду и карту: связь в ущелье пропадает, а погода меняется за полчаса.</p>", count: 9))</article></body></html>
    """
}
