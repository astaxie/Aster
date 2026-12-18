import Foundation

#if canImport(AsterNativeLogin)
import AsterNativeLogin
#endif

enum PreviousAppData {
    private static let prefix = "lobster"
    private static let product = prefix + "ai"
    static let defaultNames: Set<String> = [prefix, product, prefix + " ai"]

    // Old desktop sessions can contain these identifiers in tool events and error cards.
    static func toolName(_ normalized: String) -> String {
        switch normalized {
        case product + "imagegenerate": return "asterimagegenerate"
        case product + "videogenerate": return "astervideogenerate"
        default: return normalized
        }
    }

    static func diagnosticLine(_ line: String) -> String {
        switch line {
        case "modelSource: \(product)-plan": return "modelSource: aster-plan"
        case "provider: \(product)-server": return "provider: aster-server"
        default: return line
        }
    }

    static func migratePreferences(_ defaults: UserDefaults = .standard) {
        let keys = ["api.environment", "api.environment.revision", "haptics.enabled"]
            + AppEnvironment.allCases.map { "model-icons.v1.\($0.rawValue)" }
        for key in keys {
            let old = "\(prefix).\(key)"
            let current = "aster.\(key)"
            guard let value = defaults.object(forKey: old) else { continue }
            if defaults.object(forKey: current) == nil { defaults.set(value, forKey: current) }
            defaults.removeObject(forKey: old)
        }
    }
}

enum BusinessRequestURL {
    static func make(_ components: URLComponents) -> URL? {
        guard components.scheme == "https", components.user == nil, components.password == nil,
              components.port == nil || components.port == 443,
              AppEnvironment.allCases.contains(where: { $0.apiBaseURL.host == components.host }),
              components.path.hasPrefix("/api/"), !components.path.hasPrefix("/api/auth/"),
              components.path != "/api/auth", components.path != "/api/remote/v1/ws" else {
            return components.url
        }
        let bundle = Bundle.main
        func configured(_ key: String) -> String {
            let value = (bundle.object(forInfoDictionaryKey: key) as? String)?
                .trimmingCharacters(in: .whitespacesAndNewlines)
            guard let value, !value.isEmpty, !value.contains("$(") else { return "unknown" }
            return value
        }
        var fields = [
            URLQueryItem(name: "client_platform", value: "ios"),
            URLQueryItem(name: "app_version", value: configured("CFBundleShortVersionString")),
            URLQueryItem(name: "app_channel", value: "appStore")
        ]
        #if canImport(AsterNativeLogin)
        if UserDefaults.standard.bool(forKey: InstallationConsent.key),
           let id = AsterNativeTelemetry.businessUMID?.trimmingCharacters(in: .whitespacesAndNewlines),
           !id.isEmpty, id.lowercased() != "null", id.contains(where: { $0 != "0" && $0 != "-" }) {
            fields.append(URLQueryItem(name: "umid", value: id))
        }
        #endif
        // Keep the original query bytes (including repeated names and encoded cursors).
        var added = URLComponents()
        added.queryItems = fields
        var result = components
        result.percentEncodedQuery = [components.percentEncodedQuery,
            added.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")]
            .compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: "&")
        return result.url
    }
}

enum AppEnvironment: String, CaseIterable {
    case test
    case production

    // The public app uses local icons. Deployments with catalogs opt in per environment.
    func catalogURL(for key: String, settings: [String: Any]? = Bundle.main.infoDictionary) -> URL? {
        let suffix = self == .test ? "Test" : "Production"
        guard let raw = settings?["Aster\(key)CatalogURL\(suffix)"] as? String,
              let url = URL(string: raw), url.scheme == "https", url.host == apiBaseURL.host,
              url.user == nil, url.password == nil, url.port == nil, url.fragment == nil else { return nil }
        return url
    }

    var apiBaseURL: URL {
        switch self {
        case .test:
            var components = URLComponents()
            components.scheme = "https"
            components.host = Bundle.main.object(forInfoDictionaryKey: "AsterTestAPIHost") as? String
            return components.url.flatMap { $0.host?.isEmpty == false ? $0 : nil }
                ?? URL(string: "https://example.invalid")!
        case .production:
            return URL(string: "https://aster.thinkinai.xyz")!
        }
    }
}

enum AppConfiguration {
    private static let environmentInfoKey = "AsterAPIEnvironment"
    static let environmentPreferenceKey = "aster.api.environment"
    private static let revisionKey = "aster.api.environment.revision"
    static let environmentWillChange = Notification.Name("AsterAPIEnvironmentWillChange")
    static let environmentDidChange = Notification.Name("AsterAPIEnvironmentDidChange")

    static var environment: AppEnvironment {
        environment(defaults: .standard)
    }

    // A distinct revision also rejects old responses after production → test → production.
    static var requestRevision: String {
        UserDefaults.standard.string(forKey: revisionKey) ?? "initial"
    }

    static func environment(defaults: UserDefaults) -> AppEnvironment {
        resolveEnvironment(from: defaults.string(forKey: environmentPreferenceKey)
            ?? Bundle.main.object(forInfoDictionaryKey: environmentInfoKey))
    }

    static func select(_ environment: AppEnvironment, defaults: UserDefaults = .standard,
                       notificationCenter: NotificationCenter = .default) {
        precondition(Thread.isMainThread)
        guard environment != self.environment(defaults: defaults) else { return }
        notificationCenter.post(name: environmentWillChange, object: nil)
        defaults.set(environment.rawValue, forKey: environmentPreferenceKey)
        defaults.set(UUID().uuidString, forKey: revisionKey)
        notificationCenter.post(name: environmentDidChange, object: nil)
    }

    static var apiBaseURL: URL {
        environment.apiBaseURL
    }

    static func resolveEnvironment(from value: Any?) -> AppEnvironment {
        if let rawValue = value as? String,
           let environment = AppEnvironment(rawValue: rawValue.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()) {
            return environment
        }

        return .production
    }
}

/// Ten taps must finish within one fixed window; later taps never extend it.
struct TestModeUnlockGesture {
    static let windowDuration: TimeInterval = 3
    private(set) var deadline: TimeInterval?
    private var count = 0

    mutating func tap(at time: TimeInterval = ProcessInfo.processInfo.systemUptime) -> Bool {
        if let deadline, time >= deadline || time < deadline - Self.windowDuration {
            reset()
        }
        if deadline == nil { deadline = time + Self.windowDuration }
        count += 1
        guard count == 10 else { return false }
        reset()
        return true
    }

    mutating func reset() {
        deadline = nil
        count = 0
    }
}
