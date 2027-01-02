import Foundation

/// The few words Swift shows itself. Aether's logic sends them in the interface language
/// (ios/core/strings.ts); these are for the moment before it has.
enum Strings {
    private static let lock = NSLock()
    private static var all: [String: String] = [
        "cancel": "Cancel", "close": "Close", "ok": "OK", "notSaved": "The file was not saved.",
        "pictureTitle": "Which picture should Aether look at?", "pictureLibrary": "Choose from Photos", "pictureCamera": "Take a photo", "picturePage": "The page in Aether",
        "ask": "Aether", "closePopup": "Close",
    ]

    static func text(_ key: String) -> String { lock.withLock { all[key] ?? key } }
    static func set(_ new: [String: String]) { lock.withLock { all.merge(new) { $1 } } }
}
