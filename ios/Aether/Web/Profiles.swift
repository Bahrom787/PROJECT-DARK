import CryptoKit
import Foundation
import WebKit

/// Each profile of Aether has its own cookies, storage and cache, as on the desktop.
@MainActor
final class Profiles {
    private var stores: [String: WKWebsiteDataStore] = [:]
    /// Pages' own record of where they were (WebKit's interaction state), by what the list of pages was.
    let states = PageStates()

    /// WebKit names a store by an identifier; the same profile always gets the same one.
    static func identifier(_ profile: String) -> UUID {
        let b = Array(SHA256.hash(data: Data("aether-profile:\(profile)".utf8)).prefix(16))
        return UUID(uuid: (b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], b[10], b[11], b[12], b[13], b[14], b[15]))
    }

    func store(_ profile: String) -> WKWebsiteDataStore {
        if let store = stores[profile] { return store }
        let store = profile.isEmpty ? WKWebsiteDataStore.default() : WKWebsiteDataStore(forIdentifier: Self.identifier(profile))
        stores[profile] = store
        return store
    }

    func cookies(_ profile: String, _ url: URL?, _ done: @escaping ([HTTPCookie]) -> Void) {
        store(profile).httpCookieStore.getAllCookies { all in
            guard let url, let host = url.host?.lowercased() else { return done(all) }
            done(all.filter { cookie in
                let domain = cookie.domain.lowercased()
                let fits = domain.hasPrefix(".") ? host == domain.dropFirst() || host.hasSuffix(domain) : host == domain
                let path = url.path.isEmpty ? "/" : url.path
                return fits && (!cookie.isSecure || url.scheme == "https") && path.hasPrefix(cookie.path) && (cookie.expiresDate.map { $0 > Date() } ?? true)
            })
        }
    }

    private static let types: [String: Set<String>] = [
        "cache": [WKWebsiteDataTypeDiskCache, WKWebsiteDataTypeMemoryCache, WKWebsiteDataTypeOfflineWebApplicationCache],
        "cookies": [WKWebsiteDataTypeCookies],
        "localstorage": [WKWebsiteDataTypeLocalStorage, WKWebsiteDataTypeSessionStorage],
        "indexdb": [WKWebsiteDataTypeIndexedDBDatabases, WKWebsiteDataTypeWebSQLDatabases],
        "cachestorage": [WKWebsiteDataTypeFetchCache],
        "serviceworkers": [WKWebsiteDataTypeServiceWorkerRegistrations],
        "filesystem": [WKWebsiteDataTypeFileSystem],
    ]

    func install(on core: CoreRuntime) {
        core.mainAnswerLater("profile.cookies") { [self] args, done in
            cookies(args.string("profile"), (args["url"] as? String).flatMap { URL(string: $0) }) { found in
                done(.success(found.map { c -> Args in
                    var cookie: Args = ["name": c.name, "domain": c.domain, "path": c.path, "secure": c.isSecure, "httpOnly": c.isHTTPOnly]
                    if let date = c.expiresDate { cookie["expirationDate"] = date.timeIntervalSince1970 }
                    return cookie
                }))
            }
        }
        core.mainAnswerLater("profile.clear") { [self] args, done in
            let store = store(args.string("profile"))
            let types = (args["types"] as? [String] ?? []).reduce(into: Set<String>()) { $0.formUnion(Self.types[$1] ?? []) }
            let finish = { done(.success(nil)) }
            guard let host = (args["origin"] as? String).flatMap({ URL(string: $0)?.host?.lowercased() }) else {
                states.clear()
                return store.removeData(ofTypes: types, modifiedSince: .distantPast, completionHandler: finish)
            }
            store.fetchDataRecords(ofTypes: types) { records in
                // WebKit keeps site data by registrable domain.
                let mine = records.filter { host == $0.displayName.lowercased() || host.hasSuffix("." + $0.displayName.lowercased()) }
                store.removeData(ofTypes: types, for: mine, completionHandler: finish)
            }
        }
    }
}

/// WebKit's own state of a tab (its pages with scroll places and forms), so a tab that slept or an
/// app that was ended comes back as it was. Aether's own list of pages names it.
@MainActor
final class PageStates {
    private let folder = Files.shared.data.appendingPathComponent("page-states")
    private var fresh: [String: Data] = [:]

    private func key(_ entries: [Args], _ index: Int) -> String {
        let text = entries.map { $0.string("url") }.joined(separator: "\n") + "\n\(index)"
        return SHA256.hash(data: Data(text.utf8)).map { String(format: "%02x", $0) }.joined()
    }

    func save(_ state: Any?, _ entries: [Args], _ index: Int) {
        guard let data = state as? Data, !entries.isEmpty, data.count < 4 << 20 else { return }
        let key = key(entries, index)
        fresh[key] = data
        if fresh.count > 30 { fresh.removeValue(forKey: fresh.keys.first!) }
        DispatchQueue.global(qos: .utility).async { [folder] in
            let files = FileManager.default
            try? files.createDirectory(at: folder, withIntermediateDirectories: true)
            try? data.write(to: folder.appendingPathComponent(key), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            guard let all = try? files.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.contentModificationDateKey]), all.count > 300 else { return }
            let date = { (u: URL) in (try? u.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast }
            for old in all.sorted(by: { date($0) < date($1) }).prefix(all.count - 250) { try? files.removeItem(at: old) }
        }
    }

    func state(_ entries: [Args], _ index: Int) -> Data? {
        let key = key(entries, index)
        return fresh[key] ?? (try? Data(contentsOf: folder.appendingPathComponent(key)))
    }

    /// Together with the browsing data, so nothing about visited pages stays behind.
    func clear() {
        fresh = [:]
        try? FileManager.default.removeItem(at: folder)
    }
}
