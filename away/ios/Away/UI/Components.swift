import PhotosUI
import SwiftUI
import UIKit

/// Loads an image from an authenticated server path (photos, MMS attachments).
@MainActor
final class ImageCache {
    static let shared = ImageCache()
    private let cache = NSCache<NSString, UIImage>()
    func image(for key: String) -> UIImage? { cache.object(forKey: key as NSString) }
    func set(_ image: UIImage, for key: String) { cache.setObject(image, forKey: key as NSString) }
    func remove(_ key: String) { cache.removeObject(forKey: key as NSString) }
}

struct AuthedImage: View {
    @EnvironmentObject private var model: AppModel
    let path: String
    var contentMode: ContentMode = .fill
    @State private var image: UIImage?
    @State private var failed = false

    var body: some View {
        Group {
            if let image {
                Image(uiImage: image).resizable().aspectRatio(contentMode: contentMode)
            } else if failed {
                Image(systemName: "photo").font(.largeTitle).foregroundStyle(Theme.textSecondary)
            } else {
                ProgressView()
            }
        }
        .task(id: path) {
            if let cached = ImageCache.shared.image(for: path) { image = cached; return }
            do {
                let data = try await model.api().data(path: path)
                if let ui = UIImage(data: data) {
                    ImageCache.shared.set(ui, for: path)
                    image = ui
                } else { failed = true }
            } catch { failed = true }
        }
    }
}

/// A member's round photo, or their initial.
struct MemberAvatar: View {
    let member: Member
    var size: CGFloat = 96
    var dimmed = false

    var body: some View {
        ZStack {
            Circle().fill(Theme.surface)
            if member.hasPhoto {
                AuthedImage(path: "/api/members/\(member.id)/photo")
                    .id(member.id + String(member.hasPhoto))
            } else {
                Text(member.name.prefix(1).uppercased())
                    .font(.system(size: size * 0.45, weight: .bold, design: .rounded))
                    .foregroundStyle(Theme.textPrimary)
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
        .opacity(dimmed ? 0.35 : 1)
    }
}

/// Shrinks a picked photo to a small JPEG (member photos, MMS).
enum ImageResize {
    static func jpeg(from data: Data, maxDimension: CGFloat, quality: CGFloat = 0.8) -> Data? {
        guard let image = UIImage(data: data) else { return nil }
        let scale = min(1, maxDimension / max(image.size.width, image.size.height))
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let resized = UIGraphicsImageRenderer(size: size, format: format).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
        return resized.jpegData(compressionQuality: quality)
    }
}

/// Big pill button used throughout setup.
struct BigButton: View {
    let title: String
    var systemImage: String?
    var color: Color = Theme.answer
    var foreground: Color = .black
    var isWorking = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                if isWorking { ProgressView().tint(foreground) }
                else if let systemImage { Image(systemName: systemImage) }
                Text(title)
            }
            .font(Theme.headline)
            .foregroundStyle(foreground)
            .padding(.horizontal, 28)
            .frame(minHeight: 72)
            .background(RoundedRectangle(cornerRadius: 18).fill(color))
        }
        .buttonStyle(.plain)
        .disabled(isWorking)
    }
}

/// Labeled count tile for Home Mode.
struct CountTile: View {
    let title: String
    let count: Int
    let systemImage: String
    let highlight: Color
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(alignment: .leading, spacing: 10) {
                Image(systemName: systemImage).font(.system(size: 34, weight: .semibold))
                    .foregroundStyle(count > 0 ? highlight : Theme.textSecondary)
                Text("\(count)").font(.system(size: 64, weight: .bold, design: .rounded)).monospacedDigit()
                    .foregroundStyle(count > 0 ? highlight : Theme.textPrimary)
                Text(title).font(Theme.headline).foregroundStyle(Theme.textSecondary)
            }
            .padding(26)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 26).fill(Theme.surface))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(count) \(title)")
    }
}

extension Date {
    /// "Just now", "5 min ago", "Yesterday"...
    var relative: String { formatted(.relative(presentation: .named)) }
}
