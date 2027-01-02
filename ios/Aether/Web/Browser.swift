import CryptoKit
import UIKit
import WebKit

/// Everything about pages that the logic steers: making and placing them, their menus and
/// permissions. One object for the whole app.
@MainActor
final class Browser {
    static let shared = Browser()
    /// Aether's scripts run beside a page's own, out of its reach.
    static let world = WKContentWorld.world(name: "aether")
    private static let version = UIDevice.current.systemVersion.split(separator: ".").prefix(2).joined(separator: ".")
    nonisolated static let userAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1"
    static let desktopAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/\(version) Safari/605.1.15"

    let core = CoreRuntime.shared
    let profiles = Profiles()
    let shield = Shield()
    let downloads = Downloads()
    let extensions = Extensions()
    let presenter = Presenter()
    let pictures = Pictures.shared
    private let system = SystemInfo()
    private let network = Network(core: .shared)
    private let databases = Databases(files: .shared)
    private(set) var pages: [Int: Page] = [:]
    private var requests = 0
    private var menus: [Int: (UIMenu?) -> Void] = [:]
    private var certificates = Set<String>()
    private var watchConsole = false
    weak var root: RootController?
    /// The screen assistant, while it is open.
    private var sheet: UIViewController?

    private init() {}

    func nextRequest() -> Int {
        requests += 1
        return requests
    }

    var interface: Page? { pages.values.first { $0.kind == .ui } }
    /// The page the user sees.
    var shown: Page? { pages.values.filter { $0.kind == .tab && !$0.holder.isHidden && $0.holder.bounds.width > 0 }.max { $0.holder.bounds.height < $1.holder.bounds.height } }

    // MARK: starting

    func start() {
        Crypto.install(on: core)
        DeviceKey.install(on: core)
        Files.shared.install(on: core)
        databases.install(on: core)
        system.install()
        network.install { [profiles] profile, url, done in profiles.cookies(profile, url, done) }
        profiles.install(on: core)
        shield.install(on: core)
        pictures.install(on: core)
        presenter.install(on: core)
        downloads.install(on: self)
        extensions.install(on: self)
        installViews()
        core.start(script: Bundle.main.bundleURL.appendingPathComponent("build/core/core.js"))
    }

    private static func script(_ name: String) -> String {
        (try? String(contentsOf: Bundle.main.bundleURL.appendingPathComponent("build/bridge/\(name).js"), encoding: .utf8)) ?? ""
    }
    private let pageScript = Browser.script("page")
    private let hostScript = Browser.script("host")
    private let consoleScript = Browser.script("console")

    func configuration(_ kind: PageKind, _ profile: String) -> WKWebViewConfiguration {
        let c = WKWebViewConfiguration()
        c.websiteDataStore = profiles.store(profile)
        c.setURLSchemeHandler(AetherScheme(isInterface: kind == .ui), forURLScheme: "aether")
        c.applicationNameForUserAgent = "Version/\(Self.version) Mobile/15E148 Safari/604.1"
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = .audio
        c.preferences.isElementFullscreenEnabled = true
        c.preferences.isFraudulentWebsiteWarningEnabled = true
        let content = c.userContentController
        content.addUserScript(WKUserScript(source: hostScript, injectionTime: .atDocumentStart, forMainFrameOnly: false, in: Self.world))
        content.addUserScript(WKUserScript(source: pageScript, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .page))
        if kind == .tab {
            if shield.gpc {
                content.addUserScript(WKUserScript(source: "if(location.protocol!=='aether:')try{Object.defineProperty(Navigator.prototype,'globalPrivacyControl',{get:()=>true,enumerable:true,configurable:true})}catch{}", injectionTime: .atDocumentStart, forMainFrameOnly: false, in: .page))
            }
            if watchConsole { content.addUserScript(WKUserScript(source: consoleScript, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .page)) }
            extensions.attach(c, profile)
        }
        return c
    }

    // MARK: pages

    private func with(_ args: Args, _ action: (Page) -> Void) {
        if let page = pages[args.int("id")] { action(page) }
    }

    private func installViews() {
        core.mainNotice("view.create") { [self] args in
            let page = Page(id: args.int("id"), kind: PageKind(rawValue: args.string("kind")) ?? .tab, profile: args.string("profile"), browser: self)
            pages[page.id] = page
            root?.add(page)
        }
        core.mainNotice("view.close") { [self] args in
            guard let page = pages.removeValue(forKey: args.int("id")) else { return }
            page.close()
            if page.kind == .window { dismissSheet() }
        }
        core.mainNotice("view.load") { [self] args in with(args) { $0.load(args.string("url")) } }
        core.mainNotice("view.html") { [self] args in with(args) { $0.show(html: args.string("html"), as: args.string("url")) } }
        core.mainNotice("view.reload") { [self] args in with(args) { $0.reload(fresh: args.bool("fresh")) } }
        core.mainNotice("view.stop") { [self] args in with(args) { $0.web.stopLoading() } }
        core.mainNotice("view.go") { [self] args in with(args) { $0.go(by: args.int("by")) } }
        core.mainNotice("view.focus") { [self] args in with(args) { _ = $0.web.becomeFirstResponder() } }
        core.mainNotice("view.zoom") { [self] args in with(args) { $0.web.pageZoom = args.double("factor") } }
        core.mainNotice("view.mute") { [self] args in with(args) { $0.setMuted(args.bool("muted")) } }
        core.mainNotice("view.emulate") { [self] args in with(args) { $0.emulate(args) } }
        core.mainNotice("view.desktopSite") { [self] args in with(args) { $0.setDesktop(args.bool("on"), reload: true) } }
        core.mainNotice("view.send") { [self] args in with(args) { $0.send(["channel": args.string("channel"), "payload": args.string("payload")]) } }
        core.mainNotice("ipc.reply") { [self] args in
            pages[args.int("view")]?.send(args.filter { ["call", "result", "error"].contains($0.key) })
        }
        core.mainNotice("view.decide") { [self] args in
            for page in pages.values { page.decided(args.int("request"), args.bool("allow")) }
        }
        core.mainNotice("view.place") { [self] args in with(args) { place($0, args) } }
        core.mainAnswerLater("view.restore") { [self] args, done in
            done(.success(["restored": pages[args.int("id")]?.restore(args["entries"] as? [Args] ?? [], args.int("index")) ?? false]))
        }
        core.mainAnswerLater("view.eval") { [self] args, done in
            guard let page = pages[args.int("id")] else { return done(.failure(HostError("The page was closed"))) }
            page.evaluate(args.string("code"), world: args.string("world"), done)
        }
        core.mainAnswerLater("view.capture") { [self] args, done in
            guard let page = pages[args.int("id")], page.web.bounds.width > 0 else { return done(.success(nil)) }
            pictures.capture(page.web, args.rect("rect")) { done(.success($0)) }
        }
        core.mainAnswerLater("view.captureAll") { [self] args, done in
            guard let page = pages[args.int("id")] else { return done(.failure(HostError("The page was closed"))) }
            pictures.captureAll(page.web, done)
        }
        core.mainNotice("view.print") { [self] args in
            with(args) { page in
                let printer = UIPrintInteractionController.shared
                let info = UIPrintInfo(dictionary: nil)
                info.jobName = page.web.title ?? "Aether"
                printer.printInfo = info
                printer.printFormatter = page.web.viewPrintFormatter()
                printer.present(animated: true)
            }
        }
        core.mainNotice("view.copyImage") { [self] args in
            with(args) { page in
                page.evaluateTouched { params in
                    guard let url = URL(string: params.string("srcURL")) else { return }
                    URLSession.shared.dataTask(with: url) { data, _, _ in
                        guard let image = data.flatMap({ UIImage(data: $0) }) else { return }
                        DispatchQueue.main.async { UIPasteboard.general.image = image }
                    }.resume()
                }
            }
        }
        core.mainNotice("view.menuItems") { [self] args in
            menus.removeValue(forKey: args.int("request"))?((args["items"] as? [Args]).map { menu($0) })
        }
        core.mainNotice("view.edit") { args in
            let actions: [String: Selector] = ["copy": #selector(UIResponderStandardEditActions.copy(_:)), "cut": #selector(UIResponderStandardEditActions.cut(_:)), "paste": #selector(UIResponderStandardEditActions.paste(_:)), "pasteAndMatchStyle": #selector(UIResponderStandardEditActions.pasteAndMatchStyle(_:)), "selectAll": #selector(UIResponderStandardEditActions.selectAll(_:)), "undo": Selector(("undo:")), "redo": Selector(("redo:"))]
            guard let action = actions[args.string("role")], let web = self.shown?.web else { return }
            web.becomeFirstResponder()
            UIApplication.shared.sendAction(action, to: nil, from: nil, for: nil)
        }
        core.mainNotice("console.watch") { [self] _ in
            guard !watchConsole else { return }
            watchConsole = true
            for page in pages.values where page.kind == .tab {
                page.web.configuration.userContentController.addUserScript(WKUserScript(source: consoleScript, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .page))
            }
        }
        core.mainNotice("window.fullScreen") { [self] args in root?.fullScreen = args.bool("on") }
        core.mainNotice("window.show") { [self] args in with(args) { page in args.bool("visible") ? present(page) : dismissSheet() } }
        core.mainNotice("ui.tell") { [self] args in tellInterface(args) }
        core.mainAnswerLater("screen.size") { [self] _, done in
            done(.success(root.map { RootController.size($0.view) } ?? RootController.size(UIView(frame: UIScreen.main.bounds))))
        }
        core.mainNotice("keyboard.set") { [self] args in root?.shortcuts = (args["items"] as? [Args] ?? []) }
    }

    private func place(_ page: Page, _ args: Args) {
        let holder = page.holder
        if let bounds = args.rect("bounds"), holder.frame != bounds { holder.frame = bounds }
        if args["visible"] != nil { holder.isHidden = !args.bool("visible") }
        if args["radius"] != nil { holder.layer.cornerRadius = args.double("radius") }
        if let color = args["color"] as? String, let color = UIColor(hex: color) {
            holder.backgroundColor = color
            if page.kind == .tab { page.web.underPageBackgroundColor = color }
        }
        if args.bool("raise") { holder.superview?.bringSubviewToFront(holder) }
    }

    // MARK: the interface

    func tellInterface(_ message: Args) { interface?.send(["channel": "phone", "payload": jsonText(message)]) }

    /// A sheet or a menu of the interface lies over the page: every touch is for it.
    func covered(_ on: Bool) { root?.covered = on }

    func fromInterface(_ name: String, _ args: Args) {
        switch name {
        case "share":
            presenter.share([URL(string: args.string("url")) as Any? ?? args.string("url")])
        case "haptic": UIImpactFeedbackGenerator(style: .light).impactOccurred()
        case "paste": tellInterface(["type": "paste", "text": UIPasteboard.general.string ?? ""])
        case "over":
            root?.over = (args["rects"] as? [Args] ?? []).compactMap { (["rect": $0] as Args).rect("rect") }
        default: core.send("interface", ["name": name, "args": args])
        }
    }

    // MARK: menus

    private func menu(_ items: [Args]) -> UIMenu {
        // Separators become groups, as iOS draws them.
        var groups: [[UIMenuElement]] = [[]]
        for item in items {
            if item.string("type") == "separator" {
                groups.append([])
            } else if let inner = item["items"] as? [Args] {
                let sub = menu(inner)
                groups[groups.count - 1].append(UIMenu(title: item.string("label"), children: sub.children))
            } else {
                let id = item.int("id")
                groups[groups.count - 1].append(UIAction(title: item.string("label"), attributes: item.bool("enabled") ? [] : .disabled, state: item.bool("checked") ? .on : .off) { [core] _ in
                    core.send("interface", ["name": "menu.pick", "args": ["id": id]])
                })
            }
        }
        groups.removeAll { $0.isEmpty }
        return UIMenu(children: groups.count == 1 ? groups[0] : groups.map { UIMenu(title: "", options: .displayInline, children: $0) })
    }

    func menu(for page: Page, _ params: Args, _ done: @escaping (UIMenu?) -> Void) {
        let request = nextRequest()
        menus[request] = done
        core.send("view.menu", ["id": page.id, "request": request, "params": params])
        // While the logic waits for an answer of the user it has none for us.
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in self?.menus.removeValue(forKey: request)?(nil) }
    }

    // MARK: windows

    func openPopup(_ configuration: WKWebViewConfiguration, from page: Page) -> WKWebView {
        let popup = PopupController(configuration: configuration, browser: self, page: page)
        presenter.present(UINavigationController(rootViewController: popup))
        return popup.web
    }

    private func present(_ page: Page) {
        if sheet != nil { return }
        let controller = UIViewController()
        controller.view.backgroundColor = .clear
        page.holder.isHidden = false
        page.holder.frame = controller.view.bounds
        page.holder.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        controller.view.addSubview(page.holder)
        controller.modalPresentationStyle = .overFullScreen
        controller.modalTransitionStyle = .crossDissolve
        sheet = controller
        presenter.present(controller)
    }

    private func dismissSheet() {
        let open = sheet
        sheet = nil
        open?.presentingViewController?.dismiss(animated: true)
    }

    // MARK: certificates

    func certificate(_ trust: SecTrust, _ host: String, _ profile: String) {
        guard let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate], let first = chain.first else { return }
        let der = SecCertificateCopyData(first) as Data
        let fingerprint = "sha256/" + Data(SHA256.hash(data: der)).base64EncodedString()
        guard certificates.insert("\(profile)|\(host)|\(fingerprint)").inserted else { return }
        core.send("certificate", ["profile": profile, "host": host, "der": der.base64EncodedString(), "fingerprint": fingerprint])
    }

    // MARK: the app's life

    func becameActive(_ active: Bool) {
        core.send("app.active", ["active": active])
        if !active { for page in pages.values { page.remember() } }
    }

    /// A link, or a picture for the assistant, from another app.
    func open(_ url: URL) {
        if url.scheme == "http" || url.scheme == "https" {
            core.whenReady { [core] in core.send("app.open", ["url": url.absoluteString]) }
        } else if url.isFileURL {
            let access = url.startAccessingSecurityScopedResource()
            defer { if access { url.stopAccessingSecurityScopedResource() } }
            if let data = try? Data(contentsOf: url), UIImage(data: data) != nil { openPicture(data) }
        }
    }

    /// The assistant opens with this picture; what is sent, and where, the user decides there.
    func openPicture(_ data: Data) {
        presenter.shared = data
        core.whenReady { [core] in core.send("app.command", ["id": "ai.screen"]) }
    }
}

extension UIColor {
    /// #rgb, #rrggbb and #rrggbbaa.
    convenience init?(hex: String) {
        var text = hex.hasPrefix("#") ? String(hex.dropFirst()) : hex
        if text.count == 3 { text = text.map { "\($0)\($0)" }.joined() }
        guard text.count == 6 || text.count == 8, let n = UInt64(text, radix: 16) else { return nil }
        let v = text.count == 6 ? n << 8 | 0xff : n
        self.init(red: CGFloat(v >> 24 & 0xff) / 255, green: CGFloat(v >> 16 & 0xff) / 255, blue: CGFloat(v >> 8 & 0xff) / 255, alpha: CGFloat(v & 0xff) / 255)
    }
}
