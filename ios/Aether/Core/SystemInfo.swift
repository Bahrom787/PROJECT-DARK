import Darwin
import Foundation
import UIKit
@preconcurrency import UserNotifications

/// What the logic asks about the iPhone itself.
@MainActor
final class SystemInfo: NSObject, UNUserNotificationCenterDelegate {
    private let core = CoreRuntime.shared
    private var clicked: [String: Int] = [:]

    func install() {
        core.answer("system.languages") { _ in Locale.preferredLanguages }
        core.answer("system.info") { _ in
            let total = Double(ProcessInfo.processInfo.physicalMemory)
            // What iOS would still give this app; the simulator does not say.
            let free = Double(os_proc_available_memory())
            return ["totalMemory": total, "freeMemory": free > 0 ? free : total / 2, "cpus": [] as [Any]]
        }
        core.answer("system.usage") { _ in ["cpuPercent": Self.cpu(), "memoryKb": Self.memory() / 1024] }
        core.mainAnswerLater("system.dark") { _, done in done(.success(UIScreen.main.traitCollection.userInterfaceStyle != .light)) }
        UIDevice.current.isBatteryMonitoringEnabled = true
        core.mainAnswerLater("system.onBattery") { _, done in done(.success(UIDevice.current.batteryState == .unplugged)) }
        NotificationCenter.default.addObserver(forName: UIDevice.batteryStateDidChangeNotification, object: nil, queue: .main) { [core] _ in
            MainActor.assumeIsolated { core.send("system.onBattery", ["onBattery": UIDevice.current.batteryState == .unplugged]) }
        }
        NotificationCenter.default.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { [core] _ in core.send("app.memory") }

        core.mainAnswerLater("system.openUrl") { args, done in
            guard let url = URL(string: args.string("url")) else { return done(.failure(HostError("Not an address"))) }
            UIApplication.shared.open(url) { opened in
                done(opened ? .success(nil) : .failure(HostError("No app opens this link")))
            }
        }
        core.mainNotice("system.learnWord") { UITextChecker.learnWord($0.string("word")) }
        core.mainNotice("system.copy") { UIPasteboard.general.string = $0.string("text") }
        core.mainNotice("system.notify") { [weak self] in self?.notify($0) }
        core.mainNotice("app.quit") { _ in }
        core.notice("strings") { args in Strings.set(args.compactMapValues { $0 as? String }) }
        UNUserNotificationCenter.current().delegate = self
    }

    // MARK: notifications

    private func notify(_ args: Args) {
        let center = UNUserNotificationCenter.current()
        let content = UNMutableNotificationContent()
        content.title = args.string("title")
        content.body = args.string("body")
        let id = UUID().uuidString
        clicked[id] = args.int("id")
        // iOS asks the user once, at the first notification there is to show.
        center.requestAuthorization(options: [.alert, .sound]) { allowed, _ in
            if allowed { center.add(UNNotificationRequest(identifier: id, content: content, trigger: nil)) }
        }
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner])
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
        let id = response.notification.request.identifier
        DispatchQueue.main.async {
            MainActor.assumeIsolated {
                if let n = self.clicked[id] { self.core.send("notification.click", ["id": n]) }
            }
            completionHandler()
        }
    }

    // MARK: this app's own use

    nonisolated private static func memory() -> Double {
        var info = task_vm_info_data_t()
        var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        let status = withUnsafeMutablePointer(to: &info) {
            $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) }
        }
        return status == KERN_SUCCESS ? Double(info.phys_footprint) : 0
    }

    nonisolated private static func cpu() -> Double {
        var threads: thread_act_array_t?
        var count: mach_msg_type_number_t = 0
        guard task_threads(mach_task_self_, &threads, &count) == KERN_SUCCESS, let threads else { return 0 }
        defer { vm_deallocate(mach_task_self_, vm_address_t(UInt(bitPattern: threads)), vm_size_t(Int(count) * MemoryLayout<thread_t>.stride)) }
        var total = 0.0
        for i in 0..<Int(count) {
            var info = thread_basic_info()
            var size = mach_msg_type_number_t(THREAD_INFO_MAX)
            let status = withUnsafeMutablePointer(to: &info) {
                $0.withMemoryRebound(to: integer_t.self, capacity: Int(size)) { thread_info(threads[i], thread_flavor_t(THREAD_BASIC_INFO), $0, &size) }
            }
            if status == KERN_SUCCESS, info.flags & TH_FLAGS_IDLE == 0 { total += Double(info.cpu_usage) / Double(TH_USAGE_SCALE) * 100 }
            mach_port_deallocate(mach_task_self_, threads[i])
        }
        return total
    }
}
