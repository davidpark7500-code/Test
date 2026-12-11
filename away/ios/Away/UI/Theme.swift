import SwiftUI

/// Readable from across a kitchen: big type, high contrast, huge touch targets.
enum Theme {
    static let background = Color.black
    static let surface = Color(white: 0.11)
    static let textPrimary = Color.white
    static let textSecondary = Color(white: 0.72)
    static let answer = Color(red: 0.20, green: 0.78, blue: 0.35)
    static let decline = Color(red: 0.95, green: 0.23, blue: 0.21)
    static let warning = Color(red: 1.0, green: 0.76, blue: 0.20)

    static let clock = Font.system(size: 120, weight: .semibold, design: .rounded).monospacedDigit()
    static let hero = Font.system(size: 64, weight: .bold, design: .rounded)
    static let title = Font.system(size: 40, weight: .bold, design: .rounded)
    static let headline = Font.system(size: 30, weight: .semibold, design: .rounded)
    static let body = Font.system(size: 24, weight: .regular, design: .rounded)
    static let caption = Font.system(size: 20, weight: .medium, design: .rounded)
}

/// Big circular call button with a text label underneath.
struct CallButton: View {
    let title: String
    let systemImage: String
    let color: Color
    var size: CGFloat = 150
    var isOn: Bool = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: 14) {
                Image(systemName: systemImage)
                    .font(.system(size: size * 0.38, weight: .semibold))
                    .foregroundStyle(.white)
                    .frame(width: size, height: size)
                    .background(Circle().fill(isOn ? color.opacity(1) : color))
                    .overlay(Circle().stroke(.white.opacity(isOn ? 0.9 : 0), lineWidth: 5))
                Text(title)
                    .font(Theme.headline)
                    .foregroundStyle(Theme.textPrimary)
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
    }
}
