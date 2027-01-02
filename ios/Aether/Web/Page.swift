import CryptoKit
import UIKit
import WebKit

enum PageKind: String {
    /// The browser's interface, clear where a page shows.
    case ui
    case tab
    /// Aether's own small pages above a page (the answer card of the assistant, the extensions panel).
    case overlay
    /// The screen assistant, a sheet of its own.
    case window
}

/// One web view and what the logic (ios/core/electron/web-contents.ts) knows it by.
@MainActor
final class Page: NSObject {
    let id: Int
    let kind: PageKind
    let profile: String
    let holder = PageHolder()
    private(set) var web: AetherWebView
    private unowned let browser: Browser
    private let core = CoreRuntime.shared
    private var observers: [NSKeyValueObservation] = []

    private var committed: URL?
    private var provisional = false
    /// The address the logic asked for: it has decided about it already.
    private var expected: URL?
    /// A name for what is shown instead of its address (the source of a page).
    private var shownAs: String?
    private var mutedFrames: [String: WKFrameInfo] = [:]
    private var media: [String: (playing: Bool, audible: Bool)] = [:]
    private var dialogs = 0
    private var muted = false
    private(set) var desktopSite = false
    private(set) var closed = false
    private var decisions: [Int: (Bool) -> Void] = [:]

    init(id: Int, kind: PageKind, profile: String, browser: Browser) {
        self.id = id
        self.kind = kind
        self.profile = profile
        self.browser = browser
        web = AetherWebView(frame: .zero, configuration: browser.configuration(kind, profile))
        super.init()
        attach()
    }

    // MARK: the web view

    private func attach() {
        web.page = self
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = kind == .tab
        web.allowsLinkPreview = kind == .tab
        web.isInspectable = true
        let messages = MessageReceiver(self)
        web.configuration.userContentController.add(messages, contentWorld: Browser.world, name: "aether")
        if kind != .tab {
            web.isOpaque = false
            web.backgroundColor = .clear
            web.scrollView.backgroundColor = .clear
            web.scrollView.isScrollEnabled = false
            web.scrollView.contentInsetAdjustmentBehavior = .never
        } else {
            let refresh = UIRefreshControl()
            refresh.addAction(UIAction { [weak self, weak refresh] _ in
                self?.reload(fresh: false)
                refresh?.endRefreshing()
            }, for: .valueChanged)
            web.scrollView.refreshControl = refresh
        }
        holder.show(web)
        holder.touched = { [weak self] in self?.wasTouched() }
        observers = [
            web.observe(\.title) { [weak self] _, _ in MainActor.assumeIsolated { self?.titleChanged() } },
            web.observe(\.url) { [weak self] _, _ in
                // The reason for a new address is known only after WebKit has told the delegate.
                DispatchQueue.main.async { MainActor.assumeIsolated { self?.addressChanged() } }
            },
        ]
    }

    /// The pages of an extension need the extension's own kind of web view.
    private func become(_ configuration: WKWebViewConfiguration) {
        observers = []
        web.removeFromSuperview()
        web = AetherWebView(frame: .zero, configuration: configuration)
        attach()
    }

    func close() {
        guard !closed else { return }
        remember()
        closed = true
        for (_, decide) in decisions { decide(false) }
        decisions = [:]
        observers = []
        web.stopLoading()
        web.navigationDelegate = nil
        web.uiDelegate = nil
        web.configuration.userContentController.removeAllScriptMessageHandlers()
        holder.removeFromSuperview()
        // WebKit ends the sound of a page only when the view itself goes.
        web.pauseAllMediaPlayback(completionHandler: nil)
        web.removeFromSuperview()
    }

    private func wasTouched() {
        if kind != .ui { tell("focus") }
        if kind == .tab { browser.tellInterface(["type": "touched"]) }
    }

    // MARK: telling the logic

    private func tell(_ event: String, _ more: Args = [:]) {
        guard !closed else { return }
        core.send("view", more.merging(["id": id, "event": event]) { $1 })
    }

    private func name(_ url: URL?) -> String {
        if let shownAs { return shownAs }
        return url.map { browser.extensions.outside($0) } ?? ""
    }

    private var history: (entries: [Args], index: Int) {
        let list = web.backForwardList
        let items = list.backList + [list.currentItem].compactMap { $0 } + list.forwardList
        var entries: [Args] = items.map { ["url": browser.extensions.outside($0.url), "title": $0.title ?? ""] }
        let index = list.backList.count
        if let shownAs {
            if entries.isEmpty { entries = [[:]] }
            if index < entries.count { entries[index] = ["url": shownAs, "title": shownAs] }
        } else if index < entries.count, let title = web.title, !title.isEmpty {
            entries[index]["title"] = title
        }
        return (entries, index)
    }

    private func tellWithHistory(_ event: String, _ more: Args = [:]) {
        let (entries, index) = history
        tell(event, more.merging(["entries": entries, "index": index]) { $1 })
    }

    private func titleChanged() {
        guard let title = web.title, !title.isEmpty, !provisional else { return }
        tellWithHistory("title", ["title": title])
    }

    private func addressChanged() {
        guard !provisional, !closed, let url = web.url, let before = committed, url != before else { return }
        committed = url
        shownAs = nil
        tellWithHistory("inPage", ["url": name(url)])
    }

    // MARK: what the logic asks

    func load(_ address: String) {
        guard let url = URL(string: address) else { return tell("fail", ["url": address, "code": NSURLErrorBadURL]) }
        shownAs = nil
        if url.scheme == "chrome-extension" {
            guard let (configuration, inside) = browser.extensions.page(url, profile) else { return tell("fail", ["url": address, "code": NSURLErrorFileDoesNotExist]) }
            become(configuration)
            expected = inside
            web.load(URLRequest(url: inside))
            return
        }
        expected = url
        provisional = true
        browser.shield.prepare(web.configuration.userContentController, for: url)
        var request = URLRequest(url: url)
        if browser.shield.gpc, kind == .tab { request.setValue("1", forHTTPHeaderField: "Sec-GPC") }
        web.load(request)
    }

    func show(html: String, as address: String) {
        shownAs = address
        provisional = true
        expected = URL(string: "about:blank")
        web.loadHTMLString(html, baseURL: nil)
    }

    func reload(fresh: Bool) {
        guard web.url != nil || committed == nil else {
            // The last page did not open, so WebKit has nothing to load again.
            return load(committed!.absoluteString)
        }
        expected = web.url
        if fresh { web.reloadFromOrigin() } else { web.reload() }
    }

    func go(by offset: Int) {
        guard let item = web.backForwardList.item(at: offset) else { return }
        shownAs = nil
        expected = item.url
        web.go(to: item)
    }

    func restore(_ entries: [Args], _ index: Int) -> Bool {
        guard index < entries.count else { return false }
        if let state = browser.profiles.states.state(entries, index) {
            provisional = true
            expected = URL(string: entries[index].string("url"))
            browser.shield.prepare(web.configuration.userContentController, for: expected)
            web.interactionState = state
            if web.backForwardList.currentItem != nil { return true }
        }
        load(entries[index].string("url"))
        return false
    }

    /// Keeps WebKit's own state of the page, for when it comes back from sleep or a new start.
    func remember() {
        guard kind == .tab, shownAs == nil, committed != nil else { return }
        let (entries, index) = history
        browser.profiles.states.save(web.interactionState, entries, index)
    }

    func setMuted(_ on: Bool) {
        muted = on
        run("aetherMute(\(on))")
        for frame in mutedFrames.values { web.evaluateJavaScript("aetherMute(\(on))", in: frame, in: Browser.world) { _ in } }
    }

    private func run(_ script: String) { web.evaluateJavaScript(script, in: nil, in: Browser.world) { _ in } }

    func setDesktop(_ on: Bool, reload again: Bool) {
        guard desktopSite != on else { return }
        desktopSite = on
        web.customUserAgent = on ? Browser.desktopAgent : nil
        if again { reload(fresh: false) }
    }

    func emulate(_ args: Args) {
        let on = args.double("width") > 0
        holder.emulated = on ? (CGSize(width: args.double("width"), height: args.double("height")), max(0.05, args.double("scale"))) : nil
        setDesktop(on && args.bool("desktop"), reload: false)
    }

    /// A message for Aether's own page (an event or the answer to a call).
    func send(_ message: Args) {
        // JSON is a JavaScript value as it stands; the text in it can hold nothing that runs.
        run("aetherIn(\(jsonText(jsonText(message))))")
    }

    func evaluate(_ code: String, world: String, _ done: @escaping CoreRuntime.Completion) {
        let body = "const value = await (\n\(code)\n); return value === undefined ? null : JSON.stringify(value);"
        web.callAsyncJavaScript(body, arguments: [:], in: nil, in: world == "page" ? .page : .world(name: world)) { result in
            switch result {
            case .success(let value): done(.success(value is NSNull ? nil : value))
            case .failure(let error):
                let e = error as NSError
                done(.failure(HostError(e.userInfo["WKJavaScriptExceptionMessage"] as? String ?? e.localizedDescription)))
            }
        }
    }

    func decided(_ request: Int, _ allow: Bool) { decisions.removeValue(forKey: request)?(allow) }

    private func ask(_ type: String, _ args: Args, _ done: @escaping (Bool) -> Void) {
        let request = browser.nextRequest()
        decisions[request] = done
        core.send(type, args.merging(["id": id, "request": request]) { $1 })
    }

    // MARK: menus

    /// What is under the finger and what is selected, for a menu of the page.
    private func touched(_ link: URL?, _ done: @escaping (Args) -> Void) {
        web.evaluateJavaScript("typeof aetherTouched === 'function' ? aetherTouched() : null", in: nil, in: Browser.world) { result in
            var params = (try? result.get() as? String).flatMap { try? JSONSerialization.jsonObject(with: Data($0.utf8)) as? Args } ?? [:]
            if let link { params["linkURL"] = link.absoluteString }
            done(params)
        }
    }

    func evaluateTouched(_ done: @escaping (Args) -> Void) { touched(nil, done) }

    /// The selection's own menu, opened from the system's one over selected text.
    func showSelectionMenu() {
        touched(nil) { [self] params in
            var params = params
            params["linkURL"] = ""
            params["mediaType"] = "none"
            core.send("view.menu", ["id": id, "params": params])
        }
    }
}

// MARK: - messages from scripts

/// WebKit holds its message handlers strongly; this one lets the page go.
private final class MessageReceiver: NSObject, WKScriptMessageHandler {
    private weak var page: Page?
    init(_ page: Page) { self.page = page }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) { page?.received(message) }
}

extension Page {
    fileprivate func received(_ message: WKScriptMessage) {
        guard !closed, message.webView === web, let text = message.body as? String, let body = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? Args else { return }
        switch body.string("type") {
        case "bridge":
            // Who asks is what WebKit says, never what the message says.
            guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == "aether", let inner = (try? JSONSerialization.jsonObject(with: Data(body.string("message").utf8))) as? Args else { return }
            bridge(inner, host: message.frameInfo.securityOrigin.host)
        case "favicon":
            guard message.frameInfo.isMainFrame else { return }
            tell("favicon", ["icons": body["icons"] as? [String] ?? []])
        case "media":
            let frame = body.string("frame")
            media[frame] = (body.bool("playing"), body.bool("audible"))
            mutedFrames[frame] = message.frameInfo
            if muted, body.bool("audible") { web.evaluateJavaScript("aetherMute(true)", in: message.frameInfo, in: Browser.world) { _ in } }
            tell("media", ["playing": media.values.contains { $0.playing }, "audible": media.values.contains { $0.audible }])
        case "console":
            tell("console", body.filter { ["level", "message", "source", "line"].contains($0.key) })
        default: break
        }
    }

    private func bridge(_ message: Args, host: String) {
        if let text = message["copy"] as? String {
            UIPasteboard.general.string = text
        } else if kind == .ui, let cover = message["cover"] as? Bool {
            browser.covered(cover)
        } else if kind == .ui, let name = message["phone"] as? String {
            browser.fromInterface(name, message["args"] as? Args ?? [:])
        } else if let call = message["call"] as? String {
            // The address of the page, as long as it belongs to the one that asks.
            let url = web.url?.host == host ? web.url!.absoluteString : "aether://\(host)/"
            core.send("ipc", ["view": id, "call": call, "channel": message.string("channel"), "args": message.string("args"), "url": url, "mainFrame": true])
        }
    }
}

// MARK: - moving between pages

extension Page: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, preferences: WKWebpagePreferences, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy, WKWebpagePreferences) -> Void) {
        preferences.preferredContentMode = desktopSite ? .desktop : .mobile
        guard let url = action.request.url else { return decisionHandler(.cancel, preferences) }
        if action.shouldPerformDownload { return decisionHandler(.download, preferences) }
        // A new window: createWebView below decides.
        guard let target = action.targetFrame else { return decisionHandler(.allow, preferences) }
        let scheme = url.scheme?.lowercased() ?? ""
        guard target.isMainFrame else {
            let own = action.sourceFrame.securityOrigin.protocol == "aether" && url.host == "preview"
            return decisionHandler(["http", "https", "about", "blob", "data"].contains(scheme) || (scheme == "aether" && own) || url.absoluteString == "about:srcdoc" ? .allow : .cancel, preferences)
        }
        let allow = { [self] in
            browser.shield.prepare(web.configuration.userContentController, for: url)
            decisionHandler(.allow, preferences)
        }
        if url == expected || action.navigationType == .backForward || action.navigationType == .reload {
            expected = nil
            return allow()
        }
        ask("view.policy", ["url": browser.extensions.outside(url), "redirect": provisional && action.navigationType == .other]) { yes in
            if yes { allow() } else { decisionHandler(.cancel, preferences) }
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping @MainActor (WKNavigationResponsePolicy) -> Void) {
        let disposition = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition")?.lowercased() ?? ""
        decisionHandler(!response.canShowMIMEType || (response.isForMainFrame && disposition.hasPrefix("attachment")) ? .download : .allow)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { browser.downloads.add(download, page: self) }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { browser.downloads.add(download, page: self) }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        provisional = true
        tell("start", ["url": name(web.url)])
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        provisional = false
        expected = nil
        committed = web.url
        media = [:]
        mutedFrames = [:]
        dialogs = 0
        tellWithHistory("commit", ["url": name(web.url)])
        tell("media", ["playing": false, "audible": false])
        if muted { run("aetherMute(true)") }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        tellWithHistory("finish", ["url": name(web.url)])
        remember()
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { failed(error) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { failed(error) }

    private func failed(_ error: Error) {
        provisional = false
        expected = nil
        let e = error as NSError
        let url = (e.userInfo[NSURLErrorFailingURLErrorKey] as? URL).map { name($0) } ?? name(web.url)
        // WebKit's own errors say that something else happened: a download, or a page not allowed.
        tell("fail", ["url": url, "code": e.domain == NSURLErrorDomain ? e.code : e.domain == "WebKitErrorDomain" ? NSURLErrorCancelled : 0])
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        provisional = false
        media = [:]
        tell("crash")
        if kind == .ui { web.load(URLRequest(url: URL(string: "aether://ui/")!)) }
    }

    func webView(_ webView: WKWebView, didReceive challenge: URLAuthenticationChallenge, completionHandler: @escaping @MainActor (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
        let space = challenge.protectionSpace
        switch space.authenticationMethod {
        case NSURLAuthenticationMethodServerTrust:
            // WebKit checks the certificate; Aether only remembers it for the page information.
            completionHandler(.performDefaultHandling, nil)
            if let trust = space.serverTrust { browser.certificate(trust, space.host, profile) }
        case NSURLAuthenticationMethodHTTPBasic, NSURLAuthenticationMethodHTTPDigest, NSURLAuthenticationMethodDefault:
            guard challenge.previousFailureCount < 4 else { return completionHandler(.performDefaultHandling, nil) }
            browser.presenter.signIn(host: space.host) { name, password in
                completionHandler(name == nil ? .cancelAuthenticationChallenge : .useCredential, name.map { URLCredential(user: $0, password: password ?? "", persistence: .forSession) })
            }
        default: completionHandler(.performDefaultHandling, nil)
        }
    }
}

// MARK: - what a page asks the user

extension Page: WKUIDelegate {
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures features: WKWindowFeatures) -> WKWebView? {
        let url = action.request.url
        let address = url?.absoluteString ?? ""
        let sized = features.width != nil || features.height != nil
        // A window a page opened for itself (signing in, paying) has to be able to answer it.
        if kind == .tab, sized || address.isEmpty || address == "about:blank" { return browser.openPopup(configuration, from: self) }
        tell("open", ["url": address, "background": false])
        return nil
    }

    private func mayAsk(_ done: () -> Void) -> Bool {
        // A page out of sight or one that never stops asking does not take the screen.
        guard !holder.isHidden, dialogs < 20, !closed else {
            done()
            return false
        }
        dialogs += 1
        return true
    }

    private func speaker(_ frame: WKFrameInfo) -> String { frame.securityOrigin.protocol == "aether" || frame.securityOrigin.host.isEmpty ? "Aether" : frame.securityOrigin.host }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor () -> Void) {
        guard mayAsk(completionHandler) else { return }
        browser.presenter.ask(title: speaker(frame), message: message, buttons: [Strings.text("ok")], cancel: 0, stop: stopper) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor (Bool) -> Void) {
        guard mayAsk({ completionHandler(false) }) else { return }
        browser.presenter.ask(title: speaker(frame), message: message, buttons: [Strings.text("ok"), Strings.text("cancel")], cancel: 1, stop: stopper) { completionHandler($0 == 0) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor (String?) -> Void) {
        guard mayAsk({ completionHandler(nil) }) else { return }
        browser.presenter.prompt(title: speaker(frame), message: prompt, text: defaultText ?? "", completionHandler)
    }

    /// From the third question on, the user can end them for this page.
    private var stopper: (() -> Void)? { dialogs > 2 ? { [weak self] in self?.dialogs = .max / 2 } : nil }

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping @MainActor (WKPermissionDecision) -> Void) {
        let types = type == .camera ? ["video"] : type == .microphone ? ["audio"] : ["video", "audio"]
        let port = origin.port == 0 ? "" : ":\(origin.port)"
        ask("view.permission", ["permission": "media", "url": "\(origin.protocol)://\(origin.host)\(port)/", "mediaTypes": types]) { decisionHandler($0 ? .grant : .deny) }
    }

    func webView(_ webView: WKWebView, contextMenuConfigurationForElement element: WKContextMenuElementInfo, completionHandler: @escaping @MainActor (UIContextMenuConfiguration?) -> Void) {
        guard kind == .tab else { return completionHandler(nil) }
        // The menu opens at once and is filled a moment later: if it came only with its items, a
        // finger lifted before that would open the link instead.
        let link = element.linkURL
        completionHandler(UIContextMenuConfiguration(identifier: nil, previewProvider: nil) { [weak self] _ in
            UIMenu(children: [UIDeferredMenuElement.uncached { provide in
                guard let self else { return provide([]) }
                self.touched(link) { params in self.browser.menu(for: self, params) { provide($0?.children ?? []) } }
            }])
        })
    }
}

// MARK: - views

/// Adds Aether's menu to the one iOS shows over selected text.
final class AetherWebView: WKWebView {
    weak var page: Page?

    override func buildMenu(with builder: UIMenuBuilder) {
        super.buildMenu(with: builder)
        guard builder.system == .context, page?.kind == .tab else { return }
        let action = UIAction(title: "Aether", image: UIImage(systemName: "sparkles")) { [weak self] _ in self?.page?.showSelectionMenu() }
        builder.insertSibling(UIMenu(title: "", options: .displayInline, children: [action]), afterMenu: .standardEdit)
    }
}

/// The place of a page on the screen. Its corners and its colour are the logic's.
@MainActor
final class PageHolder: UIView {
    var touched: (() -> Void)?
    var emulated: (size: CGSize, scale: Double)? { didSet { setNeedsLayout() } }
    private var content: UIView?

    override init(frame: CGRect) {
        super.init(frame: frame)
        clipsToBounds = true
        isHidden = true
        addGestureRecognizer(TouchWatcher { [weak self] in self?.touched?() })
    }
    required init?(coder: NSCoder) { fatalError("Made in code only") }

    func show(_ view: UIView) {
        content = view
        addSubview(view)
        setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        guard let content else { return }
        content.transform = .identity
        if let emulated {
            content.bounds = CGRect(origin: .zero, size: emulated.size)
            content.transform = CGAffineTransform(scaleX: emulated.scale, y: emulated.scale)
            content.center = CGPoint(x: emulated.size.width * emulated.scale / 2, y: emulated.size.height * emulated.scale / 2)
        } else {
            content.frame = bounds
        }
    }
}

/// Notices a touch and leaves it to whatever it was meant for.
private final class TouchWatcher: UIGestureRecognizer, UIGestureRecognizerDelegate {
    private let seen: () -> Void
    init(_ seen: @escaping () -> Void) {
        self.seen = seen
        super.init(target: nil, action: nil)
        cancelsTouchesInView = false
        delaysTouchesEnded = false
        delegate = self
    }
    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
        seen()
        state = .failed
    }
    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }
}
