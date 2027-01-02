import UIKit

/// The one screen of Aether: pages at the bottom, the interface over them, small panels on top.
final class RootController: UIViewController {
    private let browser = Browser.shared
    private let stage = Stage()

    var covered = false { didSet { stage.covered = covered } }
    var over: [CGRect] = [] { didSet { stage.over = over } }
    var fullScreen = false {
        didSet {
            setNeedsStatusBarAppearanceUpdate()
            setNeedsUpdateOfHomeIndicatorAutoHidden()
        }
    }
    var shortcuts: [Args] = [] { didSet { commands = Self.commands(shortcuts) } }
    private var commands: [UIKeyCommand] = []
    private var dark: Bool?

    override var prefersStatusBarHidden: Bool { fullScreen }
    override var prefersHomeIndicatorAutoHidden: Bool { fullScreen }
    override var canBecomeFirstResponder: Bool { true }
    override var keyCommands: [UIKeyCommand]? { commands }

    override func loadView() { view = stage }

    override func viewDidLoad() {
        super.viewDidLoad()
        browser.root = self
        for page in browser.pages.values.sorted(by: { $0.id < $1.id }) { add(page) }
        NotificationCenter.default.addObserver(self, selector: #selector(keyboard(_:)), name: UIResponder.keyboardWillChangeFrameNotification, object: nil)
        registerForTraitChanges([UITraitUserInterfaceStyle.self]) { (self: RootController, _) in
            self.browser.core.send("system.dark", ["dark": self.traitCollection.userInterfaceStyle != .light])
        }
    }

    func add(_ page: Page) {
        switch page.kind {
        case .ui:
            page.holder.isHidden = false
            stage.interface = page.holder
        case .tab: stage.pages.addSubview(page.holder)
        case .overlay: stage.panels.addSubview(page.holder)
        case .window: break
        }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        browser.core.send("screen", Self.size(view))
    }

    static func size(_ view: UIView) -> Args {
        let safe = view.bounds.inset(by: view.safeAreaInsets)
        return ["width": view.bounds.width, "height": view.bounds.height, "scale": view.traitCollection.displayScale, "safe": ["x": safe.minX, "y": safe.minY, "width": safe.width, "height": safe.height]]
    }

    /// The interface gets smaller while it is typed in, so its bars stay above the keyboard.
    @objc private func keyboard(_ note: Notification) {
        guard let frame = note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect, let window = view.window else { return }
        let top = view.convert(frame, from: window.screen.coordinateSpace).minY
        stage.keyboard = browser.interface?.holder.hasFocus == true ? max(0, view.bounds.maxY - top) : 0
    }

    // MARK: a keyboard with keys

    private static func commands(_ items: [Args]) -> [UIKeyCommand] {
        let named = ["Left": UIKeyCommand.inputLeftArrow, "Right": UIKeyCommand.inputRightArrow, "Up": UIKeyCommand.inputUpArrow, "Down": UIKeyCommand.inputDownArrow, "Escape": UIKeyCommand.inputEscape, "Tab": "\t", "Space": " ", "Plus": "+", "Enter": "\r", "F5": UIKeyCommand.f5, "F11": UIKeyCommand.f11, "F12": UIKeyCommand.f12]
        return items.compactMap { item in
            var flags: UIKeyModifierFlags = []
            var key = ""
            for part in item.string("accelerator").split(separator: "+", omittingEmptySubsequences: true).map(String.init) {
                switch part {
                case "CmdOrCtrl", "CommandOrControl", "Cmd", "Command", "Meta": flags.insert(.command)
                case "Ctrl", "Control": flags.insert(.control)
                case "Alt", "Option": flags.insert(.alternate)
                case "Shift": flags.insert(.shift)
                default: key = named[part] ?? part.lowercased()
                }
            }
            guard !key.isEmpty, !flags.isEmpty || key.count > 1 else { return nil }
            let command = UIKeyCommand(title: item.string("title"), action: #selector(ran(_:)), input: key, modifierFlags: flags, propertyList: item.string("id"))
            command.wantsPriorityOverSystemBehavior = true
            return command
        }
    }
    @objc private func ran(_ command: UIKeyCommand) {
        if let id = command.propertyList as? String { browser.core.send("app.command", ["id": id]) }
    }
}

/// Lays the three layers out and decides which of them a touch is for.
final class Stage: UIView {
    let pages = UIView()
    let panels = UIView()
    var interface: UIView? {
        didSet {
            oldValue?.removeFromSuperview()
            if let interface { insertSubview(interface, aboveSubview: pages) }
            setNeedsLayout()
        }
    }
    var covered = false
    /// Parts of the interface that lie over a page (a notice, a button).
    var over: [CGRect] = []
    var keyboard: CGFloat = 0 { didSet { if keyboard != oldValue { setNeedsLayout(); layoutIfNeeded() } } }

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = UIColor(named: "LaunchBackground") ?? .black
        addSubview(pages)
        addSubview(panels)
    }
    required init?(coder: NSCoder) { fatalError("Made in code only") }

    override func layoutSubviews() {
        super.layoutSubviews()
        pages.frame = bounds
        panels.frame = bounds
        interface?.frame = CGRect(x: 0, y: 0, width: bounds.width, height: bounds.height - keyboard)
    }

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        func inside(_ layer: UIView) -> UIView? {
            for view in layer.subviews.reversed() where !view.isHidden && view.frame.contains(point) {
                if let hit = view.hitTest(view.convert(point, from: self), with: event) { return hit }
            }
            return nil
        }
        if let hit = inside(panels) { return hit }
        if !covered, !over.contains(where: { $0.contains(point) }), let hit = inside(pages) { return hit }
        return interface.flatMap { $0.hitTest($0.convert(point, from: self), with: event) }
    }
}

extension UIView {
    /// Whether the keyboard types into this view.
    var hasFocus: Bool { isFirstResponder || subviews.contains { $0.hasFocus } }
}
