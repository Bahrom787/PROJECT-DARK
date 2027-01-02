import CryptoKit
import UIKit
import WebKit

/// Browser extensions, run by WebKit itself (iOS 18.4 and later). The logic keeps the list of
/// folders and turns extensions on and off; their pages open in the same panel as on the desktop.
@MainActor
final class Extensions {
    private unowned var browser: Browser!
    private var impl: AnyObject?

    func install(on browser: Browser) {
        self.browser = browser
        if #available(iOS 18.4, *) { impl = ExtensionHost(browser) }
        browser.core.mainAnswerLater("extension.load") { [self] args, done in
            guard #available(iOS 18.4, *), let host = impl as? ExtensionHost else { return done(.failure(HostError(Strings.text("extensionsNeedUpdate")))) }
            host.load(args.string("path"), args.string("profile"), done)
        }
        browser.core.mainNotice("extension.unload") { [self] args in
            if #available(iOS 18.4, *) { (impl as? ExtensionHost)?.unload(args.string("id"), args.string("profile")) }
        }
    }

    func attach(_ configuration: WKWebViewConfiguration, _ profile: String) {
        if #available(iOS 18.4, *) { configuration.webExtensionController = (impl as? ExtensionHost)?.controller(profile) }
    }

    /// The web view settings and the real address for a page of an extension.
    func page(_ url: URL, _ profile: String) -> (WKWebViewConfiguration, URL)? {
        guard #available(iOS 18.4, *) else { return nil }
        return (impl as? ExtensionHost)?.page(url, profile)
    }

    /// The logic knows these pages by the name they have in Chromium.
    nonisolated func outside(_ url: URL) -> String {
        url.scheme == "webkit-extension" ? "chrome-extension" + url.absoluteString.dropFirst("webkit-extension".count) : url.absoluteString
    }
}

@available(iOS 18.4, *)
@MainActor
private final class ExtensionHost: NSObject, WKWebExtensionControllerDelegate {
    private unowned let browser: Browser
    private var controllers: [String: WKWebExtensionController] = [:]
    private var windows: [String: ExtensionWindow] = [:]

    init(_ browser: Browser) { self.browser = browser }

    func controller(_ profile: String) -> WKWebExtensionController {
        if let c = controllers[profile] { return c }
        let configuration = WKWebExtensionController.Configuration(identifier: Profiles.identifier("extensions-\(profile)"))
        configuration.defaultWebsiteDataStore = browser.profiles.store(profile)
        let c = WKWebExtensionController(configuration: configuration)
        c.delegate = self
        controllers[profile] = c
        windows[profile] = ExtensionWindow(browser, profile)
        return c
    }

    private func context(_ id: String, _ profile: String) -> WKWebExtensionContext? {
        controllers[profile]?.extensionContexts.first { $0.uniqueIdentifier == id }
    }

    func load(_ path: String, _ profile: String, _ done: @escaping CoreRuntime.Completion) {
        // The same folder keeps its name, and with it the extension's saved data. Letters a to p, as in Chromium.
        let id = String(SHA256.hash(data: Data(path.utf8)).prefix(16).flatMap { [$0 >> 4, $0 & 15] }.map { Character(UnicodeScalar(97 + $0)) })
        Task { @MainActor in
            do {
                let found = try await WKWebExtension(resourceBaseURL: Files.shared.url(path))
                let controller = controller(profile)
                if let old = context(id, profile) { try controller.unload(old) }
                let context = WKWebExtensionContext(for: found)
                context.uniqueIdentifier = id
                context.baseURL = URL(string: "webkit-extension://\(id)/")!
                // The user saw what it asks for when adding it, as on the desktop.
                for permission in found.requestedPermissions { context.setPermissionStatus(.grantedExplicitly, for: permission) }
                for pattern in found.allRequestedMatchPatterns { context.setPermissionStatus(.grantedExplicitly, for: pattern) }
                try controller.load(context)
                done(.success(["id": id, "name": found.displayName ?? "", "version": found.version ?? "", "path": path, "manifest": found.manifest]))
            } catch {
                done(.failure(error))
            }
        }
    }

    func unload(_ id: String, _ profile: String) {
        if let context = context(id, profile) { try? controllers[profile]?.unload(context) }
    }

    func page(_ url: URL, _ profile: String) -> (WKWebViewConfiguration, URL)? {
        guard let id = url.host, let configuration = context(id, profile)?.webViewConfiguration, let inside = URL(string: "webkit-extension" + url.absoluteString.dropFirst("chrome-extension".count)) else { return nil }
        let content = configuration.userContentController
        content.removeAllUserScripts()
        content.removeAllScriptMessageHandlers()
        return (configuration, inside)
    }

    func webExtensionController(_ controller: WKWebExtensionController, openWindowsFor context: WKWebExtensionContext) -> [any WKWebExtensionWindow] {
        windows.values.filter { controllers[$0.profile] === controller }
    }
    func webExtensionController(_ controller: WKWebExtensionController, focusedWindowFor context: WKWebExtensionContext) -> (any WKWebExtensionWindow)? {
        windows.values.first { controllers[$0.profile] === controller }
    }
    func webExtensionController(_ controller: WKWebExtensionController, openNewTabUsing configuration: WKWebExtension.TabConfiguration, for context: WKWebExtensionContext, completionHandler: @escaping ((any WKWebExtensionTab)?, (any Error)?) -> Void) {
        if let url = configuration.url { browser.core.send("app.open", ["url": url.absoluteString]) }
        completionHandler(nil, nil)
    }
}

@available(iOS 18.4, *)
@MainActor
private final class ExtensionWindow: NSObject, WKWebExtensionWindow {
    let profile: String
    private unowned let browser: Browser
    private var known: [Int: ExtensionTab] = [:]

    init(_ browser: Browser, _ profile: String) {
        self.browser = browser
        self.profile = profile
    }

    private func tab(_ page: Page) -> ExtensionTab {
        if let tab = known[page.id] { return tab }
        let tab = ExtensionTab(page, self)
        known[page.id] = tab
        return tab
    }

    func tabs(for context: WKWebExtensionContext) -> [any WKWebExtensionTab] {
        known = known.filter { browser.pages[$0.key] != nil }
        return browser.pages.values.filter { $0.kind == .tab && $0.profile == profile }.sorted { $0.id < $1.id }.map { tab($0) }
    }
    func activeTab(for context: WKWebExtensionContext) -> (any WKWebExtensionTab)? {
        browser.shown.flatMap { $0.profile == profile ? tab($0) : nil }
    }
}

@available(iOS 18.4, *)
@MainActor
private final class ExtensionTab: NSObject, WKWebExtensionTab {
    private weak var page: Page?
    private weak var owner: ExtensionWindow?
    init(_ page: Page, _ owner: ExtensionWindow) {
        self.page = page
        self.owner = owner
    }
    func window(for context: WKWebExtensionContext) -> (any WKWebExtensionWindow)? { owner }
    func webView(for context: WKWebExtensionContext) -> WKWebView? { page?.web }
    func title(for context: WKWebExtensionContext) -> String? { page?.web.title }
    func url(for context: WKWebExtensionContext) -> URL? { page?.web.url }
    func isLoadingComplete(for context: WKWebExtensionContext) -> Bool { !(page?.web.isLoading ?? false) }
}
