import SwiftUI
import UIKit
import UserNotifications

@main
struct AwayApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var finish = FinishStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(appDelegate.model)
                .environmentObject(appDelegate.model.callManager)
                .environmentObject(appDelegate.model.contacts)
                .environmentObject(appDelegate.model.announcer)
                .environmentObject(appDelegate.model.glance)
                .environmentObject(appDelegate.model.timers)
                .environmentObject(appDelegate.model.calendar)
                .environmentObject(appDelegate.model.nightMode)
                .environmentObject(finish)
                .preferredColorScheme(.dark)
                .persistentSystemOverlays(.hidden)
        }
        .onChange(of: scenePhase) { _, phase in
            // A kitchen iPad should never auto-lock while Away is open (it dims itself at night instead).
            appDelegate.model.nightMode.sceneBecameActive(phase == .active)
            if phase == .active {
                appDelegate.model.callManager.registerForCalls()
                Task {
                    await appDelegate.model.refreshAll()
                    await appDelegate.model.glance.refresh()
                    await appDelegate.model.calendar.reload()
                }
            }
        }
    }
}

@MainActor
final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    let model = AppModel()

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        // PushKit must be set up during launch: iOS may have launched us just to deliver a call.
        model.bootstrap()
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        model.didRegisterPushToken(deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NSLog("[Away] remote notification registration failed: \(error.localizedDescription)")
    }

    /// While Away is on screen it already shows everything live (and rings finished timers itself),
    /// so it never shows its own banners on top.
    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        []
    }

    /// Tapping an alert on the lock screen opens the matching tab.
    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let thread = response.notification.request.content.threadIdentifier
        await MainActor.run {
            switch thread {
            case "texts": model.selectedTab = .messages
            case "voicemail": model.selectedTab = .voicemail
            case "calls": model.selectedTab = .calls
            default: model.selectedTab = .home
            }
        }
    }
}
