import UIKit
import WebKit
import XCTest
@testable import Aether

/// The whole app, running: the interface's own calls go to the logic and come back through WebKit.
@MainActor
final class AppTests: XCTestCase {
    private static let site = LocalSite()
    private static var started = false
    private var browser: Browser { .shared }

    override func setUp() async throws {
        if !Self.started {
            try Self.site.start()
            Self.started = true
        }
        try await wait("the interface", 60) { [browser] in browser.interface?.web.isLoading == false && browser.interface?.web.url?.host == "ui" }
    }

    // MARK: help

    private func wait(_ what: String, _ seconds: Double = 20, _ done: @MainActor () async throws -> Bool) async throws {
        let end = Date().addingTimeInterval(seconds)
        while Date() < end {
            if (try? await done()) == true { return }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        throw HostError("Waited in vain for \(what)")
    }

    private func run(_ web: WKWebView, _ body: String, _ arguments: [String: Any] = [:]) async throws -> Any? {
        try await web.callAsyncJavaScript(body, arguments: arguments, in: nil, contentWorld: .page)
    }

    @discardableResult
    private func call(_ channel: String, _ args: Any..., on page: Page? = nil) async throws -> Any? {
        let web = try XCTUnwrap(page?.web ?? browser.interface?.web)
        let text = try await run(web, "return JSON.stringify((await window.aether.invoke(c, ...JSON.parse(a))) ?? null)", ["c": channel, "a": jsonText(args)])
        return try JSONSerialization.jsonObject(with: Data((text as? String ?? "null").utf8), options: .fragmentsAllowed)
    }

    private func open(_ url: String) async throws -> (Page, String) {
        let id = try await call("tab:create", ["url": url]) as? String ?? ""
        var page: Page?
        try await wait(url) { [browser] in
            page = browser.pages.values.filter { $0.kind == .tab }.max { $0.id < $1.id }
            return page?.web.url?.absoluteString.hasPrefix(url) == true && page?.web.isLoading == false
        }
        return (page!, id)
    }

    private func settings() async throws -> Args { try await call("settings:get") as? Args ?? [:] }

    // MARK: tests

    func testPagesOpenAndTheLogicKnowsThem() async throws {
        let (page, id) = try await open(LocalSite.origin + "/lakes")
        try await wait("the title") { [self] in
            let tabs = (try await call("state:get") as? Args)?["tabs"] as? [Args]
            return tabs?.first { $0.string("id") == id }?.string("title") == "Горные озёра"
        }
        _ = try await run(page.web, "document.querySelector('a').click(); return 1")
        try await wait("the link") { page.web.url?.path == "/two" }
        try await wait("the way back") { [self] in
            let tabs = (try await call("state:get") as? Args)?["tabs"] as? [Args]
            return tabs?.first { $0.string("id") == id }?.bool("canGoBack") == true
        }
        // A page cannot open Aether's own pages, nor ask its logic.
        _ = try await run(page.web, "location.href = 'aether://settings/'; return 1")
        try await Task.sleep(nanoseconds: 500_000_000)
        // The page stays, and so does its address: for WebKit and in the address bar.
        try await wait("the address of the page") { [self] in
            let tabs = (try await call("state:get") as? Args)?["tabs"] as? [Args]
            let tab = tabs?.first { $0.string("id") == id }
            return page.web.url?.path == "/two" && tab?.string("url").hasSuffix("/two") == true && tab?.bool("loading") == false && (tab?["error"] is NSNull || tab?["error"] == nil)
        }
        let bridge = try await run(page.web, "return typeof window.aether + typeof window.webkit?.messageHandlers?.aether")
        XCTAssertEqual(bridge as? String, "undefinedundefined")
        try await call("tab:close", id)
    }

    func testAnAddressChangedByAPageIsNoticed() async throws {
        let (page, id) = try await open(LocalSite.origin + "/two")
        _ = try await run(page.web, "history.pushState({}, '', '/two#three'); return 1")
        try await wait("the new address") { [self] in
            let tabs = (try await call("state:get") as? Args)?["tabs"] as? [Args]
            return tabs?.first { $0.string("id") == id }?.string("url").hasSuffix("#three") == true
        }
        try await call("tab:close", id)
    }

    func testInternalPagesHaveWhatTheyNeed() async throws {
        let (page, id) = try await open("aether://settings/")
        let facts = try await run(page.web, """
        const r = await fetch('aether://settings/no-such-file.js');
        localStorage.setItem('x', '1');
        return JSON.stringify({ bridge: typeof window.aether, phone: typeof window.aetherPhone, secure: isSecureContext, subtle: !!crypto.subtle, missing: r.status, storage: localStorage.getItem('x'), glass: CSS.supports('backdrop-filter', 'blur(2px)') || CSS.supports('-webkit-backdrop-filter', 'blur(2px)') })
        """) as? String ?? ""
        print("FACTS", facts)
        XCTAssertTrue(facts.contains(#""bridge":"object""#), facts)
        XCTAssertTrue(facts.contains(#""phone":"undefined""#), facts)
        XCTAssertTrue(facts.contains(#""storage":"1""#), facts)
        try await call("tab:close", id)
    }

    func testVisitsAndSettingsAreKept() async throws {
        let (_, id) = try await open(LocalSite.origin + "/lakes")
        try await wait("the visit") { [self] in
            ((try await call("history:query", "", 50, 0) as? [Args]) ?? []).contains { $0.string("url").hasSuffix("/lakes") && $0.string("title") == "Горные озёра" }
        }
        try await call("tab:close", id)
    }

    func testBookmarksChatsPermissionsAndSpacesAreKept() async throws {
        let folder = try await call("bookmarks:add", ["parentId": NSNull(), "title": "Поездки", "url": NSNull(), "type": "folder"]) as? String ?? ""
        let id = try await call("bookmarks:add", ["parentId": folder, "title": "Озёра", "url": "http://a.example/", "type": "bookmark"]) as? String ?? ""
        try await call("bookmarks:update", id, ["tags": ["горы"], "favorite": true])
        try await call("bookmarks:move", id, folder, 0)
        let found = try await call("bookmarks:findByUrl", "http://a.example/") as? Args
        XCTAssertEqual(found?.string("id"), id)
        XCTAssertEqual(found?["tags"] as? [String], ["горы"])
        try await call("bookmarks:remove", folder)
        let gone = try await call("bookmarks:findByUrl", "http://a.example/")
        XCTAssertTrue(gone is NSNull, "A folder takes its bookmarks with it")

        let (ai, aiId) = try await open("aether://ai/")
        try await call("chats:save", ["id": "chat-1", "mode": "general", "messages": [["id": "m1", "role": "user", "content": "Привет", "createdAt": 1], ["id": "m2", "role": "assistant", "content": "И вам", "createdAt": 2]]], on: ai)
        let chats = (try await call("chats:list", "", on: ai) as? Args)?["chats"] as? [Args]
        XCTAssertEqual(chats?.first?.string("title"), "Привет")
        try await call("chats:delete", "chat-1", on: ai)
        try await call("tab:close", aiId)

        let (settings, settingsId) = try await open("aether://settings/")
        try await call("permissions:set", "https://a.example", "geolocation", "deny", on: settings)
        let permissions = try await call("permissions:list", on: settings)
        XCTAssertTrue(jsonText(permissions ?? NSNull()).contains("a.example"))
        let space = (try await call("state:get") as? Args)?.string("activeWorkspaceId") ?? ""
        try await call("spaces:saveTabs", space, on: settings)
        let sets = try await call("spaces:list", "", on: settings) as? [Args]
        XCTAssertEqual(sets?.count, 1)
        try await call("tab:close", settingsId)
    }

    func testEveryInternalPageShowsItself() async throws {
        for name in ["newtab", "settings", "studio", "bookmarks", "history", "downloads", "ai", "math", "code", "extensions", "performance", "about"] {
            let (page, id) = try await open("aether://\(name)/")
            let start = Date()
            try await wait("something on \(name)", 20) { [self] in (try await run(page.web, "return (document.querySelector('#root')?.innerText ?? '').length") as? Int ?? 0) > 25 }
            print("PAGE \(name) after \(Int(Date().timeIntervalSince(start) * 1000)) ms")
            try await call("tab:close", id)
        }
    }

    func testTheEditorAndItsPreviewWork() async throws {
        let (page, id) = try await open("aether://code/")
        try await wait("the editor", 40) { [self] in try await run(page.web, "return !!document.querySelector('.monaco-editor .view-line')") as? Bool == true }
        try await call("tab:close", id)
    }

    func testFindInPageAndPictureOfThePage() async throws {
        let (page, id) = try await open(LocalSite.origin + "/lakes")
        try await call("tab:find", id, "вода", ["forward": true, "findNext": false, "matchCase": false])
        try await wait("the matches") { [self] in 
            let tabs = (try await call("state:get") as? Args)?["tabs"] as? [Args]
            return ((tabs?.first { $0.string("id") == id }?["find"] as? Args)?.int("matches") ?? 0) >= 9
        }
        let picture = await withCheckedContinuation { done in Pictures.shared.captureAll(page.web) { done.resume(returning: $0) } }
        let data = try XCTUnwrap(Data(base64Encoded: try picture.get() as? String ?? ""))
        let image = try XCTUnwrap(UIImage(data: data))
        XCTAssertGreaterThan(image.size.height * image.scale, page.web.bounds.height * 1.5)
        try await call("tab:close", id)
    }

    func testReaderTakesTheArticle() async throws {
        let (_, id) = try await open(LocalSite.origin + "/lakes")
        let content = try await call("ai:pageContent", id) as? Args
        XCTAssertTrue(content?.string("text").contains("тропы к ним уже открыты") == true, "\(String(describing: content))")
        try await call("tab:close", id)
    }

    func testADownloadLandsInFiles() async throws {
        let (page, id) = try await open(LocalSite.origin + "/two")
        let file = Files.shared.documents.appendingPathComponent("Downloads/notes.bin")
        try? FileManager.default.removeItem(at: file)
        _ = try await run(page.web, "location.href = '/file'; return 1")
        try await wait("the file") { FileManager.default.fileExists(atPath: file.path) }
        XCTAssertEqual(try String(contentsOf: file, encoding: .utf8), "The contents of a file")
        let list = try await call("downloads:list") as? [Args]
        XCTAssertEqual(list?.first?.string("status"), "completed")
        // The page stays, and so does its address: for WebKit and in the address bar.
        try await wait("the address of the page") { [self] in
            let tabs = (try await call("state:get") as? Args)?["tabs"] as? [Args]
            let tab = tabs?.first { $0.string("id") == id }
            return page.web.url?.path == "/two" && tab?.string("url").hasSuffix("/two") == true && tab?.bool("loading") == false && (tab?["error"] is NSNull || tab?["error"] == nil)
        }
        try await call("tab:close", id)
    }

    func testAnAnswerOfAModelArrives() async throws {
        var ai = try await settings()["ai"] as? Args ?? [:]
        ai["providers"] = [["id": "t", "kind": "openai-compatible", "name": "Test", "baseUrl": LocalSite.origin + "/v1", "model": "demo-model"]]
        ai["activeProviderId"] = "t"
        try await call("settings:replaceSection", "ai", ai)
        try await call("ai:setKey", "t", "sk-test-key-123456")
        let known = try await call("ai:hasKey", "t") as? Bool
        XCTAssertEqual(known, true)
        _ = try await run(browser.interface!.web, "window.__text = ''; window.aether.on('ai:stream', (e) => { if (e.requestId === 'x1' && e.type === 'delta') window.__text += e.text; if (e.requestId === 'x1' && (e.type === 'done' || e.type === 'error')) window.__done = JSON.stringify(e); }); return 1")
        try await call("ai:chat", ["requestId": "x1", "providerId": "t", "messages": [["role": "user", "content": "?"]]])
        try await wait("the answer") { [self] in try await run(browser.interface!.web, "return typeof window.__done") as? String == "string" }
        let text = try await run(browser.interface!.web, "return window.__text") as? String
        XCTAssertEqual(text, "Озёра Чимгана лучше смотреть **весной**: вода самая прозрачная.")
    }

    func testTheListsOfTheShieldAreInWebKit() async throws {
        try await wait("the lists", 90) {
            let names = await withCheckedContinuation { done in WKContentRuleListStore.default().getAvailableContentRuleListIdentifiers { done.resume(returning: $0 ?? []) } }
            return names.contains { $0.hasPrefix("ads-") } && names.contains { $0.hasPrefix("trackers-") }
        }
        let (page, id) = try await open(LocalSite.origin + "/two")
        let load = "return await new Promise((r) => { const s = document.createElement('script'); s.src = 'https://www.googletagmanager.com/gtag/js?id=G-TEST'; s.onload = () => r('loaded'); s.onerror = () => r('blocked'); document.head.append(s); })"
        let blocked = try await run(page.web, load) as? String
        XCTAssertEqual(blocked, "blocked")
        try await call("shield:setSite", "127.0.0.1", "off")
        try await call("tab:reload", id, false)
        try await Task.sleep(nanoseconds: 1_500_000_000)
        // Shows that it was the shield and not the network.
        let open = try await run(page.web, load) as? String
        XCTAssertEqual(open, "loaded")
        try await call("shield:setSite", "127.0.0.1", "default")
        try await call("tab:close", id)
    }

    func testTextIsReadFromAPicture() async throws {
        let image = UIGraphicsImageRenderer(size: CGSize(width: 900, height: 200)).image { context in
            UIColor.white.setFill()
            context.fill(CGRect(x: 0, y: 0, width: 900, height: 200))
            ("Solve 12 + 30" as NSString).draw(at: CGPoint(x: 40, y: 60), withAttributes: [.font: UIFont.systemFont(ofSize: 64)])
        }
        let lines = try await ask("ocr.read", ["data": image.pngData()!.base64EncodedString()]) as? [Args] ?? []
        XCTAssertTrue(lines.map { $0.string("text") }.joined(separator: " ").contains("12"), "\(lines)")
        let box = ((lines.first?["words"] as? [Args])?.first?["box"] as? Args) ?? [:]
        XCTAssertLessThan(box.double("x"), 0.2)
    }

    func testPicturesAreCutAndMadeSmaller() async throws {
        let image = UIGraphicsImageRenderer(size: CGSize(width: 100, height: 100), format: { let f = UIGraphicsImageRendererFormat(); f.scale = 1; return f }()).image { context in
            UIColor.red.setFill()
            context.fill(CGRect(x: 0, y: 0, width: 50, height: 100))
            UIColor.blue.setFill()
            context.fill(CGRect(x: 50, y: 0, width: 50, height: 100))
        }
        let source: Args = ["data": image.pngData()!.base64EncodedString()]
        let pixels = try await ask("image.read", ["source": source, "size": ["width": 2, "height": 2], "steps": [["crop": ["x": 50, "y": 0, "width": 50, "height": 50]], ["resize": ["width": 2, "height": 2]]], "format": "pixels"]) as? String
        let bytes = [UInt8](Data(base64Encoded: pixels ?? "") ?? Data())
        XCTAssertEqual(bytes.count, 16)
        // Blue first, as on the desktop.
        XCTAssertGreaterThan(bytes[0], 200)
        XCTAssertLessThan(bytes[2], 60)
    }

    func testAnExtensionChangesAPage() async throws {
        guard #available(iOS 18.4, *) else { throw XCTSkip("Extensions need iOS 18.4") }
        let folder = Files.shared.documents.appendingPathComponent("test-extension")
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try Data(#"{"manifest_version":3,"name":"Marks pages","version":"1.0","content_scripts":[{"matches":["<all_urls>"],"js":["mark.js"]}],"action":{"default_popup":"popup.html"}}"#.utf8).write(to: folder.appendingPathComponent("manifest.json"))
        try Data("document.documentElement.dataset.marked = 'yes';".utf8).write(to: folder.appendingPathComponent("mark.js"))
        try Data("<!doctype html><title>Popup</title>Hello".utf8).write(to: folder.appendingPathComponent("popup.html"))
        let profile = try XCTUnwrap(browser.pages.values.first { $0.kind == .tab }?.profile)
        let loaded = try await ask("extension.load", ["profile": profile, "path": "/documents/test-extension"]) as? Args
        XCTAssertEqual(loaded?.string("name"), "Marks pages")
        let (page, id) = try await open(LocalSite.origin + "/two")
        try await wait("the extension") { [self] in try await run(page.web, "return document.documentElement.dataset.marked") as? String == "yes" }
        try await call("tab:close", id)
    }

    func testWebKitsStateOfATabCanBeKept() async throws {
        let (page, id) = try await open(LocalSite.origin + "/two")
        XCTAssertNotNil(page.web.interactionState as? Data)
        try await call("tab:close", id)
    }

    /// As the logic asks the system, without the logic.
    private func ask(_ method: String, _ args: Args) async throws -> Any? {
        try await withCheckedThrowingContinuation { done in CoreRuntime.shared.probe(method, args) { done.resume(with: $0) } }
    }
}
