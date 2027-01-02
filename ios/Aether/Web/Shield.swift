import Foundation
import WebKit

/// Aether Shield: WebKit blocks the addresses in the lists (ios/core/content-rules.ts) itself, in
/// every frame of a page. Which lists a page gets depends on the site, as on the desktop.
@MainActor
final class Shield {
    private let store = WKContentRuleListStore.default()!
    private var lists: [String: WKContentRuleList] = [:]
    private var enabled = false
    private var ads = false
    private var trackers = false
    private var sites: [String: String] = [:]
    private(set) var gpc = true
    private let applied = NSMapTable<WKUserContentController, NSArray>.weakToStrongObjects()

    func install(on core: CoreRuntime) {
        core.mainNotice("shield.configure") { [self] args in
            enabled = args.bool("enabled")
            ads = args.bool("ads")
            trackers = args.bool("trackers")
            sites = args["sites"] as? [String: String] ?? [:]
            gpc = args.bool("gpc")
        }
        core.mainAnswerLater("shield.use") { [self] args, done in
            store.lookUpContentRuleList(forIdentifier: args.string("name")) { [self] list, _ in
                if let list { use(list, args.string("category")) }
                done(.success(list != nil))
            }
        }
        core.mainAnswerLater("shield.compile") { [self] args, done in
            store.compileContentRuleList(forIdentifier: args.string("name"), encodedContentRuleList: args.string("rules")) { [self] list, error in
                guard let list else { return done(.failure(HostError(error?.localizedDescription ?? "The list could not be used"))) }
                use(list, args.string("category"))
                done(.success(nil))
            }
        }
    }

    private func use(_ list: WKContentRuleList, _ category: String) {
        lists[category] = list
        // Earlier versions of the same list are only in the way.
        store.getAvailableContentRuleListIdentifiers { [store] names in
            for name in names ?? [] where name.hasPrefix(category + "-") && name != list.identifier {
                store.removeContentRuleList(forIdentifier: name) { _ in }
            }
        }
    }

    private func mode(_ host: String) -> String? {
        var parts = host.lowercased().split(separator: ".")[...]
        while !parts.isEmpty {
            if let mode = sites[parts.joined(separator: ".")] { return mode }
            parts = parts.dropFirst()
        }
        return nil
    }

    /// Called before a page opens; the page gets the lists of its site.
    func prepare(_ content: WKUserContentController, for url: URL?) {
        var wanted: [WKContentRuleList] = []
        if enabled, let host = url?.host, url?.scheme == "http" || url?.scheme == "https" {
            let mode = mode(host)
            if mode != "off" {
                if ads, mode != "trackers" { wanted += [lists["ads"]].compactMap { $0 } }
                if trackers { wanted += [lists["trackers"]].compactMap { $0 } }
                wanted += [lists["custom"]].compactMap { $0 }
            }
        }
        let names = wanted.compactMap(\.identifier) as NSArray
        guard applied.object(forKey: content) != names else { return }
        applied.setObject(names, forKey: content)
        content.removeAllContentRuleLists()
        for list in wanted { content.add(list) }
    }
}
