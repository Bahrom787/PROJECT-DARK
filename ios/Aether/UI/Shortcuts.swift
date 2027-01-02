import AppIntents
import UIKit

/// Actions for the Shortcuts app. Put behind a double tap on the back of the iPhone or the
/// action button, "Take Screenshot" followed by this one does what the desktop's shortcut does:
/// the assistant opens with what was on the screen. iOS lets no app take that picture itself.
struct AskAboutPicture: AppIntent {
    static let title: LocalizedStringResource = "Ask Aether about a picture"
    static let description = IntentDescription("Opens Aether's assistant with a picture, such as a screenshot. Nothing is sent until you choose to.")
    static let openAppWhenRun = true

    @Parameter(title: "Picture", supportedTypeIdentifiers: ["public.image"])
    var picture: IntentFile

    @MainActor
    func perform() async throws -> some IntentResult {
        Browser.shared.openPicture(picture.data)
        return .result()
    }
}

struct OpenInAether: AppIntent {
    static let title: LocalizedStringResource = "Open a page in Aether"
    static let openAppWhenRun = true

    @Parameter(title: "Address")
    var address: URL

    @MainActor
    func perform() async throws -> some IntentResult {
        Browser.shared.open(address)
        return .result()
    }
}

struct AetherShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: AskAboutPicture(), phrases: ["Ask \(.applicationName) about a picture"], shortTitle: "Ask about a picture", systemImageName: "sparkles")
    }
}
