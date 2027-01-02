import XCTest

/// Goes through the app as a person would and keeps a picture of every screen.
final class ScreenTests: XCTestCase {
    private let app = XCUIApplication()

    override func setUp() {
        continueAfterFailure = false
        app.launchArguments = ["-AppleLanguages", "(ru)", "-AppleLocale", "ru_RU"]
    }

    private func picture(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    func testBrowsing() {
        app.launch()
        let address = app.buttons["Адресная строка и поиск"]
        XCTAssertTrue(address.waitForExistence(timeout: 60))
        sleep(3)
        picture("01-start")
        address.tap()
        let field = app.textFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10))
        field.typeText("example.com\n")
        XCTAssertTrue(app.staticTexts["Example Domain"].waitForExistence(timeout: 30))
        picture("02-page")
    }
}
