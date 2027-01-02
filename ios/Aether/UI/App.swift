import AVFAudio
import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    private var task = UIBackgroundTaskIdentifier.invalid

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        Self.clearTemporaryFiles()
        // Sound of a page goes on when the screen is locked, also with the silent switch on.
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        Browser.shared.start()
        return true
    }

    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: session.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }

    /// Time to save, and to finish a download that is nearly there.
    func stayAwake() {
        guard task == .invalid else { return }
        task = UIApplication.shared.beginBackgroundTask { [self] in rest() }
    }
    func rest() {
        guard task != .invalid else { return }
        UIApplication.shared.endBackgroundTask(task)
        task = .invalid
    }

    private static func clearTemporaryFiles() {
        let folder = FileManager.default.temporaryDirectory
        for file in (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? [] where ["download-", "picked-", "export-", "photo-"].contains(where: { file.lastPathComponent.hasPrefix($0) }) {
            try? FileManager.default.removeItem(at: file)
        }
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var app: AppDelegate? { UIApplication.shared.delegate as? AppDelegate }

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = RootController()
        window.makeKeyAndVisible()
        self.window = window
        for context in options.urlContexts { Browser.shared.open(context.url) }
        if let url = options.userActivities.compactMap(\.webpageURL).first { Browser.shared.open(url) }
    }

    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
        for context in contexts { Browser.shared.open(context.url) }
    }
    func scene(_ scene: UIScene, continue activity: NSUserActivity) {
        if let url = activity.webpageURL { Browser.shared.open(url) }
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        app?.rest()
        Browser.shared.becameActive(true)
    }
    func sceneWillResignActive(_ scene: UIScene) { Browser.shared.becameActive(false) }
    func sceneDidEnterBackground(_ scene: UIScene) { app?.stayAwake() }
}
