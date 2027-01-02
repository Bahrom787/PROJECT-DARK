import Foundation
import JavaScriptCore

/// An error the logic gets with the code it would have had from Node or Chromium.
struct HostError: Error {
    let message: String
    var code: String?

    init(_ message: String, code: String? = nil) {
        self.message = message
        self.code = code
    }

    /// Node's codes for the file errors the logic looks at.
    init(_ error: Error) {
        let e = error as NSError
        message = e.localizedDescription
        if e.domain == NSCocoaErrorDomain {
            switch e.code {
            case NSFileNoSuchFileError, NSFileReadNoSuchFileError: code = "ENOENT"
            case NSFileWriteFileExistsError: code = "EEXIST"
            case NSFileReadNoPermissionError, NSFileWriteNoPermissionError: code = "EACCES"
            case NSFileWriteOutOfSpaceError: code = "ENOSPC"
            default: break
            }
        } else if let host = error as? HostError {
            message = host.message
            code = host.code
        }
    }

    private init(text: String) { message = text }
}

typealias Args = [String: Any]

extension Dictionary where Key == String, Value == Any {
    func string(_ key: String) -> String { self[key] as? String ?? "" }
    func int(_ key: String) -> Int { (self[key] as? NSNumber)?.intValue ?? 0 }
    func double(_ key: String) -> Double { (self[key] as? NSNumber)?.doubleValue ?? 0 }
    func bool(_ key: String) -> Bool { (self[key] as? NSNumber)?.boolValue ?? false }
    func bytes(_ key: String) -> Data { Data(base64Encoded: string(key)) ?? Data() }
    func rect(_ key: String) -> CGRect? {
        guard let r = self[key] as? Args else { return nil }
        return CGRect(x: r.double("x"), y: r.double("y"), width: r.double("width"), height: r.double("height"))
    }
}

func jsonText(_ value: Any) -> String {
    guard let data = try? JSONSerialization.data(withJSONObject: value, options: [.fragmentsAllowed, .withoutEscapingSlashes]) else { return "null" }
    return String(decoding: data, as: UTF8.self)
}

/// One thread for the logic, with a stack as large as the main thread's: the system's worker
/// threads have a small one, too small for deep JavaScript calls.
private final class CoreThread: Thread {
    private let condition = NSCondition()
    private var jobs: [() -> Void] = []

    override func main() {
        while true {
            condition.lock()
            while jobs.isEmpty { condition.wait() }
            let now = jobs
            jobs = []
            condition.unlock()
            for job in now { autoreleasepool { job() } }
        }
    }

    func run(_ job: @escaping () -> Void) {
        condition.lock()
        jobs.append(job)
        condition.signal()
        condition.unlock()
    }
}

/// Runs Aether's logic (ios/core, built into core.js) in JavaScriptCore and connects it with the
/// system. Everything that touches the JavaScript context happens on one thread.
final class CoreRuntime {
    typealias Completion = (Result<Any?, Error>) -> Void

    static let shared = CoreRuntime()

    private let thread = CoreThread()
    private var context: JSContext?
    private var timers = Set<Int>()
    private var onReady: [() -> Void] = []
    private var ready = false

    /// Answers at once, on the logic's thread.
    private var now: [String: (Args) throws -> Any?] = [:]
    /// Answers later.
    private var later: [String: (Args, @escaping Completion) -> Void] = [:]
    /// No answer.
    private var notices: [String: (Args) -> Void] = [:]
    private let files = DispatchQueue(label: "aether.files", qos: .userInitiated)

    private init() {
        thread.stackSize = 8 << 20
        thread.qualityOfService = .userInteractive
        thread.name = "Aether logic"
    }

    // MARK: what the system offers

    /// A method the logic calls and waits for; asked for with a promise, it runs in the background.
    func answer(_ method: String, _ handler: @escaping (Args) throws -> Any?) { now[method] = handler }
    func answerLater(_ method: String, _ handler: @escaping (Args, @escaping Completion) -> Void) { later[method] = handler }
    func notice(_ method: String, _ handler: @escaping (Args) -> Void) { notices[method] = handler }

    /// The same, for what has to happen on the main thread.
    func mainNotice(_ method: String, _ handler: @escaping @MainActor (Args) -> Void) {
        notices[method] = { args in DispatchQueue.main.async { MainActor.assumeIsolated { handler(args) } } }
    }
    func mainAnswerLater(_ method: String, _ handler: @escaping @MainActor (Args, @escaping Completion) -> Void) {
        later[method] = { args, done in DispatchQueue.main.async { MainActor.assumeIsolated { handler(args, done) } } }
    }

    // MARK: talking to the logic

    func send(_ type: String, _ payload: Any = NSNull()) { sendJSON(type, jsonText(payload)) }

    func sendJSON(_ type: String, _ json: String) {
        thread.run { [self] in
            context?.objectForKeyedSubscript("aetherHost")?.invokeMethod("receive", withArguments: [type, json])
        }
    }

    /// Runs once the logic has started (at once when it has).
    func whenReady(_ action: @escaping () -> Void) {
        thread.run { [self] in
            if ready { DispatchQueue.main.async(execute: action) } else { onReady.append(action) }
        }
    }

    func start(script: URL) {
        thread.start()
        thread.run { [self] in load(script) }
    }

    private func load(_ script: URL) {
        guard let context = JSContext(), let host = JSValue(newObjectIn: context) else { return }
        self.context = context
        context.name = "Aether"
        #if DEBUG
        if #available(iOS 16.4, *) { context.isInspectable = true }
        #endif
        context.exceptionHandler = { [weak self] context, error in
            let text = "\(error?.toString() ?? "unknown")\n\(error?.objectForKeyedSubscript("stack")?.toString() ?? "")"
            NSLog("[aether] %@", text)
            self?.report(text, in: context)
        }

        let sync: @convention(block) (String, String) -> String = { [weak self] method, args in self?.callNow(method, args) ?? "{}" }
        let post: @convention(block) (String, String) -> Void = { [weak self] method, args in self?.post(method, args) }
        let request: @convention(block) (Int, String, String) -> Void = { [weak self] id, method, args in self?.callLater(id, method, args) }
        let timer: @convention(block) (Int, Double) -> Void = { [weak self] id, ms in self?.startTimer(id, ms) }
        let clearTimer: @convention(block) (Int) -> Void = { [weak self] id in self?.timers.remove(id) }
        let log: @convention(block) (String, String) -> Void = { level, text in NSLog("[aether %@] %@", level, text) }
        let toBase64: @convention(block) (JSValue) -> String = { CoreRuntime.bytes(of: $0).base64EncodedString() }
        let fromBase64: @convention(block) (String) -> JSValue? = { [weak context] text in
            guard let context else { return nil }
            return CoreRuntime.typedArray(Data(base64Encoded: text, options: .ignoreUnknownCharacters) ?? Data(), in: context)
        }
        for (name, block) in [("sync", sync as Any), ("post", post), ("request", request), ("timer", timer), ("clearTimer", clearTimer), ("log", log), ("toBase64", toBase64), ("fromBase64", fromBase64)] {
            host.setObject(block, forKeyedSubscript: name as NSString)
        }
        context.setObject(host, forKeyedSubscript: "__aetherHost" as NSString)

        notices["core.ready"] = { [weak self] _ in
            guard let self else { return }
            ready = true
            let waiting = onReady
            onReady = []
            for action in waiting { DispatchQueue.main.async(execute: action) }
        }
        do {
            context.evaluateScript(try String(contentsOf: script, encoding: .utf8), withSourceURL: script)
        } catch {
            NSLog("[aether] the logic is missing: %@", "\(error)")
        }
    }

    private func report(_ text: String, in context: JSContext?) {
        guard let host = context?.objectForKeyedSubscript("aetherHost"), !host.isUndefined else { return }
        host.invokeMethod("failed", withArguments: ["main-error", text])
    }

    private func parse(_ args: String) -> Args {
        (try? JSONSerialization.jsonObject(with: Data(args.utf8))) as? Args ?? [:]
    }

    private func callNow(_ method: String, _ args: String) -> String {
        let args = parse(args)
        do {
            if let handler = now[method] { return jsonText(["ok": try handler(args) ?? NSNull()]) }
            if let handler = later[method] {
                // The logic stands still until the user has answered; the screen does not.
                let done = DispatchSemaphore(value: 0)
                var result: Result<Any?, Error> = .success(nil)
                handler(args) { result = $0; done.signal() }
                done.wait()
                return jsonText(["ok": try result.get() ?? NSNull()])
            }
            throw HostError("The app has no \(method)")
        } catch {
            return jsonText(failure(error))
        }
    }

    private func failure(_ error: Error) -> Args {
        let e = error as? HostError ?? HostError(error)
        var answer: Args = ["error": e.message]
        if let code = e.code { answer["code"] = code }
        return answer
    }

    private func callLater(_ id: Int, _ method: String, _ args: String) {
        let args = parse(args)
        let done: Completion = { [self] result in
            var answer: Args
            switch result {
            case .success(let value): answer = ["ok": value ?? NSNull()]
            case .failure(let error): answer = failure(error)
            }
            answer["id"] = id
            send("host.answer", answer)
        }
        if let handler = later[method] {
            handler(args, done)
        } else if let handler = now[method] {
            files.async { done(Result { try handler(args) }) }
        } else {
            done(.failure(HostError("The app has no \(method)")))
        }
    }

    private func post(_ method: String, _ args: String) {
        guard let handler = notices[method] else {
            NSLog("[aether] no one listens to %@", method)
            return
        }
        handler(parse(args))
    }

    #if DEBUG
    /// For tests: asks the system as the logic would.
    func probe(_ method: String, _ args: Args, _ done: @escaping Completion) {
        thread.run { [self] in
            if let handler = later[method] { handler(args, done) } else if let handler = now[method] { files.async { done(Result { try handler(args) }) } } else { done(.failure(HostError("The app has no \(method)"))) }
        }
    }
    #endif

    private func startTimer(_ id: Int, _ ms: Double) {
        timers.insert(id)
        DispatchQueue.global(qos: .userInitiated).asyncAfter(deadline: .now() + ms / 1000) { [weak self] in
            self?.thread.run {
                guard let self, self.timers.remove(id) != nil else { return }
                self.context?.objectForKeyedSubscript("aetherHost")?.invokeMethod("timer", withArguments: [id])
            }
        }
    }

    // MARK: bytes

    static func bytes(of value: JSValue) -> Data {
        guard let context = value.context?.jsGlobalContextRef, let ref = value.jsValueRef, let object = JSValueToObject(context, ref, nil), let base = JSObjectGetTypedArrayBytesPtr(context, object, nil) else { return Data() }
        let offset = JSObjectGetTypedArrayByteOffset(context, object, nil)
        let length = JSObjectGetTypedArrayByteLength(context, object, nil)
        return length == 0 ? Data() : Data(bytes: base + offset, count: length)
    }

    static func typedArray(_ data: Data, in context: JSContext) -> JSValue? {
        let memory = UnsafeMutableRawPointer.allocate(byteCount: max(1, data.count), alignment: 16)
        data.copyBytes(to: memory.assumingMemoryBound(to: UInt8.self), count: data.count)
        let array = JSObjectMakeTypedArrayWithBytesNoCopy(context.jsGlobalContextRef, kJSTypedArrayTypeUint8Array, memory, data.count, { bytes, _ in bytes?.deallocate() }, nil, nil)
        return array.map { JSValue(jsValueRef: $0, in: context) }
    }
}
