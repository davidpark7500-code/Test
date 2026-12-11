import SwiftUI

/// Right-hand column of Home Mode: severe weather, weather, timers, calendar, headlines.
struct GlanceColumn: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var glance: GlanceStore
    @EnvironmentObject private var calendar: CalendarStore
    @EnvironmentObject private var timers: KitchenTimers

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 22) {
                ForEach(glance.weather?.alerts ?? []) { WeatherAlertCard(alert: $0) }
                if model.household?.glance.weather ?? true { WeatherCard() }
                TimersCard()
                if calendar.enabled, calendar.canRead { CalendarCard() }
                if model.household?.glance.news == true, !glance.headlines.isEmpty { NewsCard() }
            }
            .padding(.vertical, 8)
        }
    }
}

private struct Panel<Content: View>: View {
    let title: String
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title).font(Theme.caption).foregroundStyle(Theme.textSecondary)
            content
        }
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 22).fill(Theme.surface))
    }
}

struct WeatherAlertCard: View {
    let alert: Weather.Alert
    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: "exclamationmark.triangle.fill").font(.system(size: 30))
            VStack(alignment: .leading, spacing: 4) {
                Text(alert.event).font(Theme.headline)
                Text(alert.ends.map { "Until \($0.formatted(date: .omitted, time: .shortened))" } ?? alert.severity)
                    .font(Theme.caption)
            }
        }
        .foregroundStyle(.black)
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 22).fill(alert.severity == "Moderate" ? Theme.warning : Color(red: 1, green: 0.45, blue: 0.35)))
        .accessibilityElement(children: .combine)
    }
}

private struct WeatherCard: View {
    @EnvironmentObject private var glance: GlanceStore
    var body: some View {
        Panel(title: glance.weather?.location ?? "Weather") {
            if let w = glance.weather {
                if let now = w.now, let t = now.temperatureF {
                    HStack(spacing: 16) {
                        Image(systemName: icon(now.icon, day: now.isDaytime)).symbolRenderingMode(.multicolor).font(.system(size: 54))
                        Text("\(t)°").font(.system(size: 64, weight: .semibold, design: .rounded)).monospacedDigit()
                        Text(now.summary).font(Theme.body).foregroundStyle(Theme.textSecondary).lineLimit(2)
                    }
                }
                ForEach(w.periods.prefix(2)) { p in
                    HStack(spacing: 12) {
                        Image(systemName: p.icon).symbolRenderingMode(.multicolor).font(.system(size: 26)).frame(width: 36)
                        Text(p.name).font(Theme.body).frame(width: 130, alignment: .leading)
                        Text("\(p.temperatureF)°").font(Theme.body.weight(.semibold)).monospacedDigit()
                        if let pop = p.precipitationChance, pop >= 20 {
                            Text("\(pop)%").font(Theme.caption).foregroundStyle(Color(red: 0.5, green: 0.75, blue: 1))
                        }
                    }
                    .foregroundStyle(Theme.textPrimary)
                }
                Text("National Weather Service").font(.system(size: 15)).foregroundStyle(Theme.textSecondary)
            } else {
                Text(glance.weatherError ?? "Loading…").font(Theme.body).foregroundStyle(Theme.textSecondary)
            }
        }
    }

    private func icon(_ name: String, day: Bool) -> String {
        guard !day else { return name }
        switch name {
        case "sun.max.fill": return "moon.stars.fill"
        case "cloud.sun.fill": return "cloud.moon.fill"
        default: return name
        }
    }
}

struct TimersCard: View {
    @EnvironmentObject private var timers: KitchenTimers
    @State private var picking = false

    var body: some View {
        Panel(title: "Timers") {
            TimelineView(.periodic(from: .now, by: 1)) { _ in
                VStack(spacing: 10) {
                    ForEach(timers.items) { item in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(format(item.remaining)).font(.system(size: 40, weight: .semibold, design: .rounded)).monospacedDigit()
                                Text(item.label).font(Theme.caption).foregroundStyle(Theme.textSecondary)
                            }
                            Spacer()
                            Button { timers.cancel(item) } label: {
                                Image(systemName: "xmark").font(.system(size: 22, weight: .bold)).foregroundStyle(Theme.textPrimary)
                                    .frame(width: 56, height: 56).background(Circle().fill(Color(white: 0.22)))
                            }
                            .buttonStyle(.plain).accessibilityLabel("Cancel \(item.label)")
                        }
                    }
                }
            }
            Button { picking = true } label: {
                Label("New timer", systemImage: "timer").font(Theme.headline).foregroundStyle(Theme.answer)
            }
            .buttonStyle(.plain)
        }
        .sheet(isPresented: $picking) { TimerPicker() }
    }

    private func format(_ s: TimeInterval) -> String {
        let total = Int(s.rounded(.up))
        return total >= 3600 ? String(format: "%d:%02d:%02d", total / 3600, total / 60 % 60, total % 60)
                             : String(format: "%d:%02d", total / 60, total % 60)
    }
}

private struct TimerPicker: View {
    @EnvironmentObject private var timers: KitchenTimers
    @Environment(\.dismiss) private var dismiss
    @State private var custom = 12.0
    private let presets: [Double] = [1, 3, 5, 8, 10, 15, 20, 30, 45, 60]

    var body: some View {
        VStack(spacing: 28) {
            Text("New timer").font(Theme.title)
            LazyVGrid(columns: Array(repeating: GridItem(.fixed(130), spacing: 18), count: 5), spacing: 18) {
                ForEach(presets, id: \.self) { m in
                    Button { timers.add(minutes: m); dismiss() } label: {
                        Text(m < 60 ? "\(Int(m)) min" : "1 hr").font(Theme.headline).foregroundStyle(Theme.textPrimary)
                            .frame(width: 130, height: 90).background(RoundedRectangle(cornerRadius: 20).fill(Theme.surface))
                    }
                    .buttonStyle(.plain)
                }
            }
            HStack(spacing: 20) {
                Stepper(value: $custom, in: 1...240, step: 1) {
                    Text("\(Int(custom)) minutes").font(Theme.headline).monospacedDigit()
                }
                .frame(width: 380)
                BigButton(title: "Start", systemImage: "play.fill") { timers.add(minutes: custom); dismiss() }
            }
        }
        .padding(40)
        .presentationDetents([.medium])
    }
}

/// Full screen "Timer done" with a big Stop button.
struct TimerDoneView: View {
    @EnvironmentObject private var timers: KitchenTimers
    var body: some View {
        ZStack {
            Theme.warning.ignoresSafeArea()
            VStack(spacing: 30) {
                Image(systemName: "timer").font(.system(size: 90, weight: .bold))
                Text(timers.ringing.map(\.label).joined(separator: ", ")).font(Theme.hero).multilineTextAlignment(.center)
                Text("is done").font(Theme.title)
                Button { timers.stopRinging() } label: {
                    Text("Stop").font(.system(size: 54, weight: .bold, design: .rounded)).foregroundStyle(Theme.warning)
                        .frame(width: 360, height: 150).background(RoundedRectangle(cornerRadius: 75).fill(.black))
                }
                .buttonStyle(.plain)
            }
            .foregroundStyle(.black)
            .padding(40)
        }
    }
}

private struct CalendarCard: View {
    @EnvironmentObject private var calendar: CalendarStore
    var body: some View {
        Panel(title: "Coming up") {
            if calendar.events.isEmpty {
                Text("Nothing today or tomorrow.").font(Theme.body).foregroundStyle(Theme.textSecondary)
            }
            ForEach(calendar.events) { e in
                HStack(alignment: .firstTextBaseline, spacing: 14) {
                    Text(when(e)).font(Theme.caption.monospacedDigit()).foregroundStyle(Theme.textSecondary).frame(width: 110, alignment: .leading)
                    Text(e.title).font(Theme.body).foregroundStyle(Theme.textPrimary).lineLimit(2)
                }
            }
        }
    }

    private func when(_ e: CalendarStore.Event) -> String {
        let tomorrow = !Calendar.current.isDateInToday(e.start)
        if e.isAllDay { return tomorrow ? "Tomorrow" : "Today" }
        let time = e.start.formatted(date: .omitted, time: .shortened)
        return tomorrow ? "Tmrw \(time)" : time
    }
}

private struct NewsCard: View {
    @EnvironmentObject private var glance: GlanceStore
    var body: some View {
        Panel(title: "Headlines") {
            ForEach(glance.headlines.prefix(5)) { h in
                VStack(alignment: .leading, spacing: 2) {
                    Text(h.title).font(Theme.body).foregroundStyle(Theme.textPrimary).lineLimit(3)
                    Text(h.source).font(.system(size: 16)).foregroundStyle(Theme.textSecondary)
                }
            }
        }
    }
}
