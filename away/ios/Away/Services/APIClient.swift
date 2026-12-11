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
            case 429: return "Too many attempts. Wait 15 minutes and try again."
            default: return "Server error \(status): \(message)"
            }
        }
    }
}

/// Talks to the Away server. Holds no provider credentials, only this iPad's device token.
struct APIClient {
    let baseURL: URL
    let deviceToken: String?

    private static let decoder: JSONDecoder = {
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

    func pair(code: String, deviceName: String) async throws -> PairResponse {
        try await send("POST", "/api/pair", body: ["code": code, "deviceName": deviceName], authenticated: false)
    }

    func voiceCredentials() async throws -> VoiceCredentials { try await send("POST", "/api/token") }
    func household() async throws -> Household { try await send("GET", "/api/household") }
    func calls(limit: Int = 50) async throws -> [CallLogEntry] {
        let r: CallsResponse = try await send("GET", "/api/calls?limit=\(limit)")
        return r.calls
    }

    private func send<T: Decodable>(_ method: String, _ path: String, body: [String: String]? = nil, authenticated: Bool = true) async throws -> T {
        guard let url = URL(string: path, relativeTo: baseURL) else { throw APIError.invalidURL }
        var req = URLRequest(url: url, timeoutInterval: 15)
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        // ngrok's free tier shows an interstitial page to browsers unless this header is set.
        req.setValue("1", forHTTPHeaderField: "ngrok-skip-browser-warning")
        if authenticated {
            guard let deviceToken else { throw APIError.notPaired }
            req.setValue("Bearer \(deviceToken)", forHTTPHeaderField: "Authorization")
        }
        if let body {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            let message = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["error"] as? String
            throw APIError.server(status: status, message: message ?? String(data: data, encoding: .utf8) ?? "")
        }
        return try Self.decoder.decode(T.self, from: data)
    }
}
