import SwiftUI

/// The phone's look: body plastic, key and handset plastic, and sheen.
/// Stored on this iPad only (it's a per-device look, not household data).
struct Finish: Equatable, Codable {
    var body: Plastic
    var keys: Plastic
    var sheen: Sheen

    var isTwoTone: Bool { keys != body }

    static let `default` = Finish(body: .almond, keys: .almond, sheen: .satin)

    /// The key color used when "two-tone" is switched on for a body color.
    static func accent(for body: Plastic) -> Plastic {
        switch body {
        case .red, .teal: return .cream
        case .black: return .almond
        case .white: return .black
        case .almond: return .walnut
        case .cream, .walnut: return .black
        }
    }

    /// The colors offered as body colors. Cream and walnut only appear as two-tone accents.
    static let bodyChoices: [Plastic] = [.almond, .white, .black, .red, .teal]
}

enum Sheen: String, Codable, CaseIterable, Identifiable {
    case gloss, satin
    var id: String { rawValue }
    var label: String { self == .gloss ? "Glossy" : "Satin" }
}

/// Plastic colors. `base` is the color at mid-tone; the shading in the generated
/// art (Assets.xcassets/Plastic) supplies the light and shadow.
enum Plastic: String, Codable, CaseIterable, Identifiable {
    case almond, white, black, red, teal, cream, walnut
    var id: String { rawValue }

    var label: String { rawValue.capitalized }

    var base: Color {
        switch self {
        case .black: return Color(hex: 0x2B2927)
        case .white: return Color(hex: 0xF2F0EA)
        case .almond: return Color(hex: 0xE2D3B4)
        case .red: return Color(hex: 0xB3222A)
        case .teal: return Color(hex: 0x5EA69E)
        case .cream: return Color(hex: 0xEFE5CF)
        case .walnut: return Color(hex: 0x6E4B2F)
        }
    }

    /// Text printed on this plastic.
    var legend: Color {
        switch self {
        case .black, .red, .walnut: return Color(hex: 0xFFF6EE)
        default: return Color(hex: 0x1E1A16)
        }
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}

/// Persists the finish in UserDefaults and publishes changes.
@MainActor
final class FinishStore: ObservableObject {
    @Published var finish: Finish { didSet { save() } }
    private let key = "away.finish"

    init() {
        if let data = UserDefaults.standard.data(forKey: key),
           let f = try? JSONDecoder().decode(Finish.self, from: data) {
            finish = f
        } else {
            finish = .default
        }
    }

    private func save() {
        if let data = try? JSONEncoder().encode(finish) { UserDefaults.standard.set(data, forKey: key) }
    }
}
