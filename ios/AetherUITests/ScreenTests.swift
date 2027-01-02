import XCTest

/// Goes through the app as a person would and keeps a picture of every screen.
final class ScreenTests: XCTestCase {
    private let app = XCUIApplication()
    private static let site = LocalSite()

    override class func setUp() { try? site.start() }
    override class func tearDown() { site.stop() }
    override func setUp() {
        continueAfterFailure = false
        app.launchArguments = ["-AppleLanguages", "(ru)", "-AppleLocale", "ru_RU"]
        addUIInterruptionMonitor(withDescription: "questions of iOS") { alert in
            guard alert.buttons.count > 0 else { return false }
            alert.buttons.element(boundBy: alert.buttons.count - 1).tap()
            return true
        }
    }

    override func tearDown() {
        guard let run = testRun, run.totalFailureCount > 0, app.state == .runningForeground else { return }
        picture("failed-\(name.filter { $0.isLetter || $0.isNumber })")
        print("SCREEN\n" + app.debugDescription.split(separator: "\n").filter { $0.contains("label:") }.prefix(120).joined(separator: "\n") + "\nSCREEN-END")
    }

    private func picture(_ name: String) {
        // Sheets slide for a moment.
        usleep(900_000)
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    private func button(_ name: String) -> XCUIElement { app.buttons.matching(NSPredicate(format: "label == %@", name)).firstMatch }
    private func text(_ part: String) -> XCUIElement { app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch }

    /// Taps the middle of what has this name. A button that stays pressed is no "button" for XCTest.
    private func press(_ name: String, file: StaticString = #filePath, line: UInt = #line) {
        var b = button(name)
        if !b.waitForExistence(timeout: 15) { b = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", name)).firstMatch }
        XCTAssertTrue(b.waitForExistence(timeout: 15), "Nothing is called \(name)", file: file, line: line)
        b.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
    }

    /// Types into what has the keyboard, which XCTest does not always notice inside a web page.
    private func type(_ words: String) {
        XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 20), "No keyboard")
        usleep(700_000)
        app.typeText(words)
    }

    private func go(_ address: String) {
        press("Адресная строка и поиск")
        type(address + "\n")
    }

    private func start() {
        app.launch()
        XCTAssertTrue(button("Адресная строка и поиск").waitForExistence(timeout: 120))
        sleep(3)
    }

    func test1Browsing() {
        start()
        picture("01-start")
        press("Адресная строка и поиск")
        type("озёра")
        picture("02-typing")
        press("Отмена")
        go("127.0.0.1:8765/lakes")
        XCTAssertTrue(text("Горные озёра Чимгана").waitForExistence(timeout: 60))
        picture("03-page")

        let link = app.links["Маршруты и стоянки"]
        link.press(forDuration: 1.3)
        picture("04-link-menu")
        let open = button("Открыть ссылку в новой вкладке")
        XCTAssertTrue(open.waitForExistence(timeout: 20))
        open.tap()

        link.tap()
        XCTAssertTrue(text("Три тропы").waitForExistence(timeout: 30))
        press("Назад")
        XCTAssertTrue(text("Горные озёра Чимгана").waitForExistence(timeout: 30))

        app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Вкладки")).firstMatch.tap()
        picture("05-tabs")
        press("Закрыть")
        press("Меню")
        picture("06-menu")
        press("Закрыть")
    }

    func test2Assistant() {
        start()
        press("ИИ-ассистент")
        press("Свой вариант")
        picture("07-assistant-setup")
        let address = app.textFields.matching(NSPredicate(format: "label BEGINSWITH %@", "Адрес сервера")).firstMatch
        XCTAssertTrue(address.waitForExistence(timeout: 20))
        address.tap()
        type("http://127.0.0.1:8765/v1\n")
        XCTAssertTrue(app.keyboards.firstMatch.waitForNonExistence(timeout: 10), "The keyboard stays over the button")
        press("Сохранить")
        let message = app.textViews.firstMatch
        XCTAssertTrue(message.waitForExistence(timeout: 30))
        message.tap()
        type("Когда лучше ехать к озёрам?")
        press("Отправить")
        XCTAssertTrue(text("прозрачная").waitForExistence(timeout: 40))
        picture("08-assistant-answer")
    }

    func test3Pages() {
        start()
        let pages = [("settings", "Язык интерфейса"), ("studio", "Копировать текущую"), ("bookmarks", "Избранное"), ("history", "Группировать по сайтам"), ("math", "(математика)"), ("code", "AI Studio"), ("extensions", "Расширения")]
        for (i, (name, word)) in pages.enumerated() {
            go("aether://\(name)")
            XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", word)).firstMatch.waitForExistence(timeout: 20), name)
            sleep(1)
            picture(String(format: "%02d-%@", 10 + i, name))
        }
    }

    func test4TabsComeBack() {
        start()
        go("127.0.0.1:8765/two")
        XCTAssertTrue(text("Три тропы").waitForExistence(timeout: 30))
        XCUIDevice.shared.press(.home)
        sleep(2)
        app.terminate()
        app.launch()
        XCTAssertTrue(text("Три тропы").waitForExistence(timeout: 60))
        picture("20-after-restart")
    }
}
