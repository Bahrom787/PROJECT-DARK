import UIKit
import WebKit

/// A window a page opened for itself, such as signing in with another account. It can talk to
/// the page that opened it, which a tab could not. It shows whose page it is and has a way out.
@MainActor
final class PopupController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    let web: WKWebView
    private let browser: Browser
    private weak var page: Page?
    private var address: NSKeyValueObservation?

    init(configuration: WKWebViewConfiguration, browser: Browser, page: Page) {
        web = WKWebView(frame: .zero, configuration: configuration)
        self.browser = browser
        self.page = page
        super.init(nibName: nil, bundle: nil)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isInspectable = true
        address = web.observe(\.url) { [weak self] web, _ in MainActor.assumeIsolated { self?.navigationItem.title = web.url?.host ?? "" } }
        navigationItem.leftBarButtonItem = UIBarButtonItem(title: Strings.text("closePopup"), primaryAction: UIAction(title: Strings.text("closePopup")) { [weak self] _ in self?.leave() })
    }
    required init?(coder: NSCoder) { fatalError("Made in code only") }

    override func loadView() { view = web }

    private func leave() { dismiss(animated: true) }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        let scheme = action.request.url?.scheme?.lowercased() ?? ""
        decisionHandler(["http", "https", "about", "blob", "data"].contains(scheme) ? (action.shouldPerformDownload ? .download : .allow) : .cancel)
    }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping @MainActor (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType ? .allow : .download)
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { page.map { browser.downloads.add(download, page: $0) } }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { page.map { browser.downloads.add(download, page: $0) } }
    func webViewDidClose(_ webView: WKWebView) { leave() }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        // One window is enough: what it opens, it opens in itself.
        webView.load(action.request)
        return nil
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor () -> Void) {
        browser.presenter.ask(title: frame.securityOrigin.host, message: message, buttons: [Strings.text("ok")], cancel: 0, stop: nil) { _ in completionHandler() }
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor (Bool) -> Void) {
        browser.presenter.ask(title: frame.securityOrigin.host, message: message, buttons: [Strings.text("ok"), Strings.text("cancel")], cancel: 1, stop: nil) { completionHandler($0 == 0) }
    }
}
