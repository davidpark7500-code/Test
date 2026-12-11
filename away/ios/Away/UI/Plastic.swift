import SwiftUI

/// Draws a generated plastic part in any color.
/// Each part ships as two gray layers: `shade` (multiplied by the color) and `gloss`
/// (white highlights on top). See design-tools/recolor.py.
struct PlasticImage: View {
    enum Part: String { case plate, key, handset, handsetBack = "handsetback" }
    let part: Part
    let color: Plastic
    let sheen: Sheen
    /// Stretchable parts keep their rounded corners; the middle stretches.
    var capInsets: EdgeInsets? = nil

    var body: some View {
        ZStack {
            layer("shade").colorMultiply(color.base)
            layer("gloss")
        }
        .accessibilityHidden(true)
    }

    private func layer(_ name: String) -> some View {
        let image = Image("plastic-\(part.rawValue)-\(sheen.rawValue)-\(name)")
        return Group {
            if let insets = capInsets {
                image.resizable(capInsets: insets, resizingMode: .stretch)
            } else {
                image.resizable().scaledToFit()
            }
        }
    }
}

extension PlasticImage {
    /// Corner sizes in points, matched to the asset scales recolor.py writes.
    static let plateInsets = EdgeInsets(top: 59, leading: 59, bottom: 59, trailing: 59)
    static let keyInsets = EdgeInsets(top: 26, leading: 26, bottom: 30, trailing: 26)
}

/// The phone body, edge to edge.
struct PhoneBody: View {
    let finish: Finish
    var body: some View {
        PlasticImage(part: .plate, color: finish.body, sheen: finish.sheen, capInsets: PlasticImage.plateInsets)
            .ignoresSafeArea()
    }
}

/// A molded key. Presses down 3 pt when touched.
struct PlasticKeyStyle: ButtonStyle {
    let color: Plastic
    let sheen: Sheen

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(color.legend)
            .padding(.horizontal, 22).padding(.top, 20).padding(.bottom, 26)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .background(PlasticImage(part: .key, color: color, sheen: sheen, capInsets: PlasticImage.keyInsets))
            .offset(y: configuration.isPressed ? 3 : 0)
            .brightness(configuration.isPressed ? -0.04 : 0)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

/// The handset. Hung up (idle or ringing) it rests in the cradle facing the wall, so you
/// see its smooth back, like a real wall phone. Off hook (dialing or on a call) it turns
/// to face you and lifts out of the cradle. Tapping it picks up or hangs up.
struct HandsetView: View {
    let finish: Finish
    var offHook = false

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 52)
                .fill(.black.opacity(0.16))
                .shadow(color: .black.opacity(0.4), radius: 5, y: 4)
            PlasticImage(part: offHook ? .handset : .handsetBack, color: finish.keys, sheen: finish.sheen)
                .padding(.vertical, 8)
                .shadow(color: .black.opacity(offHook ? 0.45 : 0.35), radius: offHook ? 18 : 10, y: offHook ? 18 : 8)
                .rotationEffect(.degrees(offHook ? -9 : 0), anchor: .top)
                .offset(x: offHook ? -26 : 0, y: offHook ? 8 : 0)
                .animation(.spring(response: 0.35, dampingFraction: 0.8), value: offHook)
        }
        .frame(width: 112)
        .accessibilityElement()
        .accessibilityLabel(offHook ? "Handset, off the hook. Tap to hang up." : "Handset, hung up. Tap to pick up.")
    }
}

/// The recessed black display.
struct GlassWindow<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        content
            .foregroundStyle(Color(hex: 0xEFEADF))
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .background(Color.black)
            .overlay(LinearGradient(colors: [.white.opacity(0.09), .clear], startPoint: .topLeading, endPoint: UnitPoint(x: 0.35, y: 0.35)).allowsHitTesting(false))
            .clipShape(RoundedRectangle(cornerRadius: 14))
            .padding(8)
            .background(RoundedRectangle(cornerRadius: 20).fill(.black.opacity(0.18)).shadow(color: .black.opacity(0.45), radius: 4, y: 3))
    }
}
