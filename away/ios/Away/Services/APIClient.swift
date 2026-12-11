import Foundation

enum APIError: LocalizedError {
    case notPaired
    case server(status: Int, message: String)
    case invalidURL

    var errorDescription: String? {
        switch self {
        case .notPaired: return "This iPad isn't paired with a server yet."
        case .invalidURL: return "That server address doesn't look right. It should start with https://"
        case let .server(status, message):
            switch status {
            case 401: return message == "invalid_or_expired_code" ? "That code is wrong or expired. Run `npm run pair` for a new one." : "This iPad is no longer paired. Pair it again."
            case 429: return "Too many attempts. Wait a few minutes and try again."
            default: return message.isEmpty ? "Server error \(status)" : message
            }
        }
    }

    var isUnauthorized: Bool { if case let .server(status, _) = self { return status == 401 } else { return false } }
}

/// Talks to the Away server. Holds no provider credentials, only this iPad's device token.
struct APIClient {
    let baseURL: URL
    let deviceToken: String?

    static let decoder: JSONDecoder = {
        let d = JSONDecoder()
        let withFraction = ISO8601DateFormatter()
        withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let plain = ISO8601DateFormatter()
        d.dateDecodingStrategy = .custom { decoder in
            let s = try decoder.singleValueContainer().decode(String.self)
            if let date = withFraction.date(from: s) ?? plain.date(from: s) { return date }
            throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "Bad date \(s)"))
        }
        return d
    }()

    static let encoder: JSONEncoder = {
        let e = JSONEncoder()
        e.dateEncodingStrategy = .iso8601
        return e
    }()

    // MARK: Pairing & credentials

    func pair(code: String, deviceName: String) async throws -> PairResponse {
        try await send("POST", "/api/pair", body: ["code": code, "deviceName": deviceName], authenticated: false)
    }
    func voiceCredentials() async throws -> VoiceCredentials { try await send("POST", "/api/token") }

    // MARK: Household

    func household() async throws -> Household { try await send("GET", "/api/household") }
    func updateHousehold(_ patch: HouseholdPatch) async throws -> Household { try await send("PATCH", "/api/household", body: patch) }
    func summary() async throws -> Summary { try await send("GET", "/api/summary") }

    func availableNumbers(areaCode: String) async throws -> [AvailableNumber] {
        let r: NumbersResponse = try await send("GET", "/api/numbers/available?areaCode=\(areaCode)")
        return r.numbers
    }
    /// Buys a number. Costs money every month: only call after the user confirmed the price.
    func purchaseNumber(_ number: String, replaceExisting: Bool = false) async throws -> Household {
        try await send("POST", "/api/numbers/purchase", body: PurchaseBody(number: number, confirmCost: true, replaceExisting: replaceExisting))
    }
    func useExistingNumber(_ number: String) async throws -> Household {
        try await send("POST", "/api/numbers/use-existing", body: ["number": number])
    }

    // MARK: Members

    func addMember(name: String, cellNumber: String, carrier: String?) async throws -> Member {
        try await send("POST", "/api/members", body: MemberBody(name: name, cellNumber: cellNumber, carrier: carrier))
    }
    func updateMember(_ id: String, _ patch: MemberPatch) async throws -> Member { try await send("PATCH", "/api/members/\(id)", body: patch) }
    func deleteMember(_ id: String) async throws { try await sendNoContent("DELETE", "/api/members/\(id)") }
    func setMemberPhoto(_ id: String, jpeg: Data) async throws {
        try await sendNoContent("PUT", "/api/members/\(id)/photo", body: ["contentType": "image/jpeg", "dataBase64": jpeg.base64EncodedString()])
    }
    func forwardingGuide(memberId: String, ringDelay: Int?) async throws -> ForwardingGuide {
        let q = ringDelay.map { "?ringDelay=\($0)" } ?? ""
        return try await send("GET", "/api/members/\(memberId)/forwarding\(q)")
    }
    func startForwardingTest(memberId: String) async throws -> ForwardingTest { try await send("POST", "/api/members/\(memberId)/forwarding-test") }
    func forwardingTest(_ id: String) async throws -> ForwardingTest { try await send("GET", "/api/forwarding-tests/\(id)") }
    func sendTestText(memberId: String) async throws -> Message { try await send("POST", "/api/members/\(memberId)/test-text") }

    // MARK: Calls & voicemail

    func calls(limit: Int = 100) async throws -> [CallLogEntry] {
        let r: CallsResponse = try await send("GET", "/api/calls?limit=\(limit)")
        return r.calls
    }
    func markCallsSeen() async throws { try await sendNoContent("POST", "/api/calls/seen") }
    func dialCheck(_ number: String) async throws -> DialCheck {
        let q = number.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? number
        return try await send("GET", "/api/dial-check?number=\(q)")
    }
    func voicemails() async throws -> [Voicemail] {
        let r: VoicemailsResponse = try await send("GET", "/api/voicemails")
        return r.voicemails
    }
    func markVoicemailListened(_ id: String) async throws { try await sendNoContent("POST", "/api/voicemails/\(id)/listened") }
    func deleteVoicemail(_ id: String) async throws { try await sendNoContent("DELETE", "/api/voicemails/\(id)") }

    // MARK: Texts

    func threads() async throws -> [ThreadSummary] {
        let r: ThreadsResponse = try await send("GET", "/api/threads")
        return r.threads
    }
    func thread(_ number: String) async throws -> [Message] {
        let r: ThreadResponse = try await send("GET", "/api/threads/\(pathNumber(number))")
        return r.messages
    }
    func sendMessage(to number: String, body: String, attachments: [OutgoingAttachment]) async throws -> Message {
        try await send("POST", "/api/threads/\(pathNumber(number))/messages", body: SendBody(body: body, attachments: attachments))
    }
    func markThreadRead(_ number: String) async throws { try await sendNoContent("POST", "/api/threads/\(pathNumber(number))/read") }

    // MARK: Favorites

    func favorites() async throws -> [Favorite] {
        let r: FavoritesResponse = try await send("GET", "/api/favorites")
        return r.favorites
    }
    func saveFavorites(_ list: [Favorite]) async throws -> [Favorite] {
        let r: FavoritesResponse = try await send("PUT", "/api/favorites", body: ["favorites": list])
        return r.favorites
    }

    // MARK: Lock-screen alerts, weather and news

    /// `environment` is "development" for Xcode builds and "production" for Ad Hoc/TestFlight/App Store.
    func registerPushToken(_ token: String?, environment: String) async throws {
        try await sendNoContent("POST", "/api/devices/apns", body: PushTokenBody(token: token, environment: environment))
    }

    func glance() async throws -> GlanceResponse { try await send("GET", "/api/glance") }

    // MARK: Raw data (photos, attachments, voicemail audio)

    func data(path: String) async throws -> Data {
        let (data, _) = try await perform(try request("GET", path, authenticated: true))
        return data
    }

    /// Request for the live event stream; the caller reads it with URLSession.bytes.
    func eventsRequest() throws -> URLRequest {
        var req = try request("GET", "/api/events", authenticated: true)
        req.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        req.timeoutInterval = 90 // server sends a heartbeat every 25s
        return req
    }

    // MARK: Plumbing

    private struct PurchaseBody: Encodable { let number: String; let confirmCost: Bool; let replaceExisting: Bool }
    private struct MemberBody: Encodable { let name: String; let cellNumber: String; let carrier: String? }
    private struct SendBody: Encodable { let body: String; let attachments: [OutgoingAttachment] }
    private struct Empty: Encodable {}
    private struct PushTokenBody: Encodable {
        let token: String?
        let environment: String
        func encode(to encoder: Encoder) throws {
            var c = encoder.container(keyedBy: CodingKeys.self)
            try c.encode(token, forKey: .token) // explicit null turns alerts off
            try c.encode(environment, forKey: .environment)
        }
        enum CodingKeys: String, CodingKey { case token, environment }
    }

    private func pathNumber(_ number: String) -> String {
        number.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? number
    }

    private func request(_ method: String, _ path: String, authenticated: Bool) throws -> URLRequest {
        guard let url = URL(string: path, relativeTo: baseURL) else { throw APIError.invalidURL }
        var req = URLRequest(url: url, timeoutInterval: 30)
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        // ngrok's free tier shows an interstitial page to browsers unless this header is set.
        req.setValue("1", forHTTPHeaderField: "ngrok-skip-browser-warning")
        if authenticated {
            guard let deviceToken else { throw APIError.notPaired }
            req.setValue("Bearer \(deviceToken)", forHTTPHeaderField: "Authorization")
        }
        return req
    }

    private func perform(_ req: URLRequest) async throws -> (Data, Int) {
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            let message = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["error"] as? String
            throw APIError.server(status: status, message: message ?? "")
        }
        return (data, status)
    }

    private func send<T: Decodable>(_ method: String, _ path: String, authenticated: Bool = true) async throws -> T {
        try await send(method, path, body: Optional<Empty>.none, authenticated: authenticated)
    }

    private func send<T: Decodable, B: Encodable>(_ method: String, _ path: String, body: B?, authenticated: Bool = true) async throws -> T {
        var req = try request(method, path, authenticated: authenticated)
        if let body {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try Self.encoder.encode(body)
        }
        let (data, _) = try await perform(req)
        return try Self.decoder.decode(T.self, from: data)
    }

    private func sendNoContent(_ method: String, _ path: String) async throws {
        _ = try await perform(try request(method, path, authenticated: true))
    }

    private func sendNoContent<B: Encodable>(_ method: String, _ path: String, body: B) async throws {
        var req = try request(method, path, authenticated: true)
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try Self.encoder.encode(body)
        _ = try await perform(req)
    }
}

struct MemberPatch: Encodable {
    var name: String?
    var cellNumber: String?
    /// Send "" to remove the dedicated number.
    var dedicatedNumber: String?
    var carrier: String?
    var ringsIpad: Bool?
    var isHome: Bool?
}
