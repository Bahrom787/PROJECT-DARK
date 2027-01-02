import Foundation

/// The made-up paths of the logic and where they really are (see ios/core/node/fs.ts). iOS moves
/// an app's folders with every update, so real paths are never kept.
final class Files {
    static let shared = Files()

    private let manager = FileManager.default
    let data: URL
    let documents: URL
    private let defaults = UserDefaults.standard
    private static let foldersKey = "aether.folders"
    private var opened: [String: URL] = [:]
    private let lock = NSLock()
    /// Shows the system's sheet for a file the user wants to have elsewhere.
    var export: ((URL, @escaping (Bool) -> Void) -> Void)?

    private init() {
        data = manager.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Aether", isDirectory: true)
        documents = manager.urls(for: .documentDirectory, in: .userDomainMask)[0]
        for folder in [data, documents.appendingPathComponent("Downloads")] {
            try? manager.createDirectory(at: folder, withIntermediateDirectories: true)
        }
    }

    // MARK: paths

    func url(_ path: String) throws -> URL {
        let parts = path.split(separator: "/", omittingEmptySubsequences: true).map(String.init)
        guard path.hasPrefix("/"), let root = parts.first, !parts.contains(".."), !path.contains("\0") else { throw HostError("Not a path of the app: \(path)", code: "EACCES") }
        let base: URL
        var rest = parts.dropFirst()
        switch root {
        case "data": base = data
        case "documents": base = documents
        case "tmp": base = manager.temporaryDirectory
        case "app": base = Bundle.main.bundleURL.appendingPathComponent("build")
        case "folders":
            guard let id = rest.first else { throw HostError("Not a folder", code: "ENOENT") }
            base = try folder(id)
            rest = rest.dropFirst()
        default: throw HostError("Not a path of the app: \(path)", code: "EACCES")
        }
        return rest.reduce(base) { $0.appendingPathComponent($1) }
    }

    /// The made-up path of a file, for addresses WebKit reports; nil for files outside.
    func path(_ url: URL) -> String? {
        let real = url.resolvingSymlinksInPath().path
        for (name, base) in [("/data", data), ("/documents", documents), ("/tmp", manager.temporaryDirectory)] {
            let root = base.resolvingSymlinksInPath().path
            if real == root { return name }
            if real.hasPrefix(root + "/") { return name + real.dropFirst(root.count) }
        }
        return nil
    }

    // MARK: folders the user picked

    /// Keeps the user's permission for a folder; returns its path for the logic.
    func keepFolder(_ url: URL) throws -> String {
        let access = url.startAccessingSecurityScopedResource()
        defer { if access { url.stopAccessingSecurityScopedResource() } }
        let bookmark = try url.bookmarkData()
        var all = defaults.dictionary(forKey: Self.foldersKey) as? [String: Data] ?? [:]
        // The name stays readable in the settings; the same folder keeps its path.
        let name = url.lastPathComponent.replacingOccurrences(of: "/", with: "_")
        var id = name
        var n = 2
        while let other = all[id], let known = try? resolve(other), known.resolvingSymlinksInPath() != url.resolvingSymlinksInPath() {
            id = "\(name) \(n)"
            n += 1
        }
        all[id] = bookmark
        defaults.set(all, forKey: Self.foldersKey)
        lock.withLock { _ = opened.removeValue(forKey: id) }
        return "/folders/\(id)"
    }

    private func resolve(_ bookmark: Data) throws -> URL {
        var stale = false
        return try URL(resolvingBookmarkData: bookmark, bookmarkDataIsStale: &stale)
    }

    private func folder(_ id: String) throws -> URL {
        lock.lock()
        defer { lock.unlock() }
        if let url = opened[id] { return url }
        guard let bookmark = (defaults.dictionary(forKey: Self.foldersKey) as? [String: Data])?[id] else { throw HostError("The folder is no longer there", code: "ENOENT") }
        let url = try resolve(bookmark)
        guard url.startAccessingSecurityScopedResource() else { throw HostError("iOS no longer allows this folder. Choose it again.", code: "EACCES") }
        opened[id] = url
        return url
    }

    /// Files of iCloud and other providers may not be on the iPhone yet; this fetches them.
    private func coordinated<T>(_ path: String, writing: Bool = false, _ work: (URL) throws -> T) throws -> T {
        let target = try url(path)
        guard path.hasPrefix("/folders/") else { return try work(target) }
        var problem: NSError?
        var result: Result<T, Error>?
        let coordinator = NSFileCoordinator()
        if writing {
            coordinator.coordinate(writingItemAt: target, options: .forReplacing, error: &problem) { url in result = Result { try work(url) } }
        } else {
            coordinator.coordinate(readingItemAt: target, error: &problem) { url in result = Result { try work(url) } }
        }
        if let problem { throw problem }
        guard let result else { throw HostError("The file could not be opened") }
        return try result.get()
    }

    // MARK: what the logic asks

    private func stat(_ url: URL, link: Bool = false) throws -> Args {
        let a = try manager.attributesOfItem(atPath: link ? url.path : url.resolvingSymlinksInPath().path)
        let type = a[.type] as? FileAttributeType
        return [
            "size": (a[.size] as? NSNumber)?.int64Value ?? 0,
            "mtimeMs": ((a[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0) * 1000,
            "type": type == .typeDirectory ? "directory" : type == .typeSymbolicLink ? "link" : "file",
        ]
    }

    func install(on core: CoreRuntime) {
        core.answer("fs.exists") { [self] args in
            guard let url = try? url(args.string("path")) else { return false }
            return manager.fileExists(atPath: url.path)
        }
        core.answer("fs.read") { [self] args in try coordinated(args.string("path")) { try Data(contentsOf: $0) }.base64EncodedString() }
        core.answer("fs.stat") { [self] args in try stat(url(args.string("path")), link: args.bool("link")) }
        core.answer("fs.realpath") { [self] args in
            let path = args.string("path")
            let real = try url(path).resolvingSymlinksInPath()
            guard manager.fileExists(atPath: real.path) else { throw HostError("No such file", code: "ENOENT") }
            // A link that leads elsewhere must not look as if it stayed.
            guard path.hasPrefix("/folders/") else { return self.path(real) ?? real.path }
            let parts = path.split(separator: "/").map(String.init)
            let root = try folder(parts[1]).resolvingSymlinksInPath().path
            return real.path == root ? "/folders/\(parts[1])" : real.path.hasPrefix(root + "/") ? "/folders/\(parts[1])" + real.path.dropFirst(root.count) : real.path
        }
        core.answer("fs.list") { [self] args in
            let folder = try url(args.string("path"))
            return try manager.contentsOfDirectory(atPath: folder.path).compactMap { name -> Args? in
                // A file that is still only in iCloud stands there under another name.
                if name.hasPrefix("."), name.hasSuffix(".icloud") { return ["name": String(name.dropFirst().dropLast(7)), "size": 0, "mtimeMs": 0, "type": "file"] }
                guard var info = try? stat(folder.appendingPathComponent(name), link: true) else { return nil }
                info["name"] = name
                return info
            }
        }
        core.answer("fs.mkdir") { [self] args in
            try manager.createDirectory(at: url(args.string("path")), withIntermediateDirectories: true)
            return nil
        }
        core.answer("fs.rename") { [self] args in
            let from = try url(args.string("from")), to = try url(args.string("to"))
            // rename() replaces the file that is there in one step, so there is always a whole one.
            guard rename(from.path, to.path) == 0 else { throw HostError(String(cString: strerror(errno)), code: errno == ENOENT ? "ENOENT" : "EIO") }
            return nil
        }
        core.answer("fs.copy") { [self] args in
            let to = try url(args.string("to"))
            try? manager.removeItem(at: to)
            try coordinated(args.string("from")) { try manager.copyItem(at: $0, to: to) }
            return nil
        }
        core.answer("fs.remove") { [self] args in
            let target = try url(args.string("path"))
            if args.bool("force"), !manager.fileExists(atPath: target.path) { return nil }
            try manager.removeItem(at: target)
            return nil
        }
        core.answerLater("fs.write") { [self] args, done in
            let path = args.string("path")
            let bytes = args["text"] != nil ? Data(args.string("text").utf8) : args.bytes("data")
            DispatchQueue.global(qos: .userInitiated).async { [self] in
                do {
                    if path.hasPrefix("/export/") { return try exportFile(String(path.dropFirst("/export/".count)), bytes, done) }
                    try write(path, bytes, append: args.bool("append"), exclusive: args.bool("exclusive"))
                    done(.success(nil))
                } catch {
                    done(.failure(error))
                }
            }
        }
    }

    private func write(_ path: String, _ bytes: Data, append: Bool, exclusive: Bool) throws {
        try coordinated(path, writing: true) { url in
            if append, let handle = try? FileHandle(forWritingTo: url) {
                defer { try? handle.close() }
                try handle.seekToEnd()
                try handle.write(contentsOf: bytes)
                return
            }
            if exclusive {
                try bytes.write(to: url, options: .withoutOverwriting)
            } else {
                try bytes.write(to: url, options: .atomic)
            }
        }
    }

    private func exportFile(_ name: String, _ bytes: Data, _ done: @escaping CoreRuntime.Completion) throws {
        let folder = manager.temporaryDirectory.appendingPathComponent("export-\(UUID().uuidString)")
        try manager.createDirectory(at: folder, withIntermediateDirectories: true)
        let file = folder.appendingPathComponent(name.isEmpty ? "aether" : name.replacingOccurrences(of: "/", with: "_"))
        try bytes.write(to: file)
        DispatchQueue.main.async { [self] in
            export?(file) { saved in
                try? self.manager.removeItem(at: folder)
                done(saved ? .success(nil) : .failure(HostError(Strings.text("notSaved"), code: "ECANCELED")))
            }
        }
    }
}
