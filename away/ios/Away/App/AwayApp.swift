import SwiftUI
import UIKit

@main
struct AwayApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(appDelegate.model)
                .environmentObject(appDelegate.model.callManager)
                .preferredColorScheme(.dark)
                .persistentSystemOverlays(.hidden)
        }
        .onChange(of: scenePhase) { _, phase in
            // A kitchen iPad should never dim or lock while the app is open.
            UIApplication.shared.isIdleTimerDisabled = (phase == .active)
            if phase == .active {
                appDelegate.model.callManager.registerWithTwilio()
                Task { await appDelegate.model.refresh() }
            }
        }
    }
}

@MainActor
final class AppDelegate: NSObject, UIApplicationDelegate {
    let model = AppModel()

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        // PushKit must be set up during launch: iOS may have launched us just to deliver a call.
        model.bootstrap()
        return true
    }
}
