import CoreLocation
import Foundation

/// Weather, severe-weather alerts and headlines for Home Mode. The server fetches and caches them
/// (US National Weather Service and RSS), so this is one small request every 15 minutes.
@MainActor
final class GlanceStore: ObservableObject {
    @Published private(set) var weather: Weather?
    @Published private(set) var weatherError: String?
    @Published private(set) var headlines: [Headline] = []
    private var timer: Timer?
    private var api: (() -> APIClient)?

    func start(api: @escaping () -> APIClient) {
        self.api = api
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 15 * 60, repeats: true) { [weak self] _ in
            Task { await self?.refresh() }
        }
        Task { await refresh() }
    }

    func refresh() async {
        guard let api else { return }
        do {
            let g = try await api().glance()
            weather = g.weather
            weatherError = g.weatherError
            headlines = g.news ?? []
        } catch {
            // Keep showing the last good data; a kitchen display shouldn't flash errors.
            if weather == nil { weatherError = "Weather unavailable right now." }
        }
    }
}

/// One-shot "use this iPad's location" for weather. Rounded to ~1 km by the server.
@MainActor
final class LocationFinder: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var continuation: CheckedContinuation<CLLocation, Error>?

    enum Failure: LocalizedError {
        case denied
        var errorDescription: String? { "Location access is off for Away. Turn it on in Settings → Privacy & Security → Location Services, or skip weather." }
    }

    func current() async throws -> HouseLocation {
        let location: CLLocation = try await withCheckedThrowingContinuation { c in
            continuation = c
            manager.delegate = self
            manager.desiredAccuracy = kCLLocationAccuracyKilometer
            switch manager.authorizationStatus {
            case .notDetermined: manager.requestWhenInUseAuthorization()
            case .denied, .restricted: finish(.failure(Failure.denied))
            default: manager.requestLocation()
            }
        }
        let place = try? await CLGeocoder().reverseGeocodeLocation(location).first
        let label = [place?.locality, place?.administrativeArea].compactMap { $0 }.joined(separator: ", ")
        return HouseLocation(latitude: location.coordinate.latitude, longitude: location.coordinate.longitude,
                             label: label.isEmpty ? nil : label)
    }

    private func finish(_ result: Result<CLLocation, Error>) {
        continuation?.resume(with: result)
        continuation = nil
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        Task { @MainActor in
            switch manager.authorizationStatus {
            case .authorizedWhenInUse, .authorizedAlways: manager.requestLocation()
            case .denied, .restricted: self.finish(.failure(Failure.denied))
            default: break
            }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let loc = locations.last else { return }
        Task { @MainActor in self.finish(.success(loc)) }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in self.finish(.failure(error)) }
    }
}
