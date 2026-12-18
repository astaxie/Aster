import AuthenticationServices
import Foundation
import UIKit

struct BrowserLoginRequest {
    static let scheme = "aster"
    private static let callback = "\(scheme)://auth/callback"
    private let state = UUID().uuidString.replacingOccurrences(of: "-", with: "")

    var url: URL? {
        var components = URLComponents(url: AppConfiguration.apiBaseURL, resolvingAgainstBaseURL: false)
        components?.path = "/login"
        components?.queryItems = [
            URLQueryItem(name: "source", value: "aster"),
            URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "redirect_uri", value: Self.callback)
        ]
        return components?.url
    }

    func authorizationCode(from callback: URL) -> String? {
        guard var components = URLComponents(url: callback, resolvingAgainstBaseURL: false),
              let items = components.queryItems, items.count == 2 else { return nil }
        components.query = nil
        guard components.string == Self.callback,
              items.first(where: { $0.name == "state" })?.value == state,
              let code = items.first(where: { $0.name == "code" })?.value,
              !code.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return nil }
        return code
    }
}

final class BrowserLoginProvider: LoginProviding {
    typealias Present = (URL, @escaping (Result<URL, LoginError>) -> Void) -> Void

    let requiresMandatoryLogin = false
    let stateChangeNotifications = [AppConfiguration.environmentDidChange]
    private let api: RemoteAPIClient
    private let credentials: RemoteAuthSessionStoring
    private let present: Present
    private var generation = 0

    init(api: RemoteAPIClient = .shared,
         credentials: RemoteAuthSessionStoring = RemoteCredentialStore.shared,
         present: @escaping Present = SystemLoginBrowser().present) {
        self.api = api
        self.credentials = credentials
        self.present = present
    }

    var currentUser: LoginUser? {
        guard let session = try? credentials.storedAuthSession(), let user = session.browserUser,
              session.ownerKey == RemoteAuthService.browserOwnerKey(user.userId) else { return nil }
        return LoginUser(usesBrowserSession: true, userID: user.userId, providerUserID: user.yid,
                         phone: nil, nickname: user.nickname, avatarURL: user.avatarUrl.flatMap(URL.init(string:)))
    }

    func login(completion: @escaping (Result<Void, LoginError>) -> Void) {
        let request = BrowserLoginRequest()
        guard let url = request.url else { completion(.failure(.unavailable)); return }
        generation += 1
        let stamp = generation
        let revision = AppConfiguration.requestRevision
        present(url) { [weak self] result in
            guard let self, self.generation == stamp, AppConfiguration.requestRevision == revision else {
                completion(.failure(.cancelled)); return
            }
            switch result {
            case .failure(let error): completion(.failure(error))
            case .success(let callback):
                guard let code = request.authorizationCode(from: callback) else {
                    completion(.failure(.invalidResponse)); return
                }
                self.exchange(code, stamp: stamp, completion: completion)
            }
        }
    }

    private func exchange(_ code: String, stamp: Int, completion: @escaping (Result<Void, LoginError>) -> Void) {
        api.post(path: "/api/auth/exchange", body: RemoteAuthExchangeRequest(authCode: code)) {
            [weak self] (result: Result<RemoteAuthExchangeData, RemoteAPIError>) in
            guard let self, self.generation == stamp else { completion(.failure(.cancelled)); return }
            switch result {
            case .failure(let error):
                completion(.failure(error.isUnauthorized ? .rejected : .unavailable))
            case .success(let data):
                guard !data.user.userId.isEmpty, !data.accessToken.isEmpty, !data.refreshToken.isEmpty else {
                    completion(.failure(.invalidResponse)); return
                }
                let session = RemoteAuthSession(ownerKey: RemoteAuthService.browserOwnerKey(data.user.userId),
                                                accessToken: data.accessToken, refreshToken: data.refreshToken,
                                                browserUser: data.user)
                do {
                    try self.credentials.save(authSession: session)
                    completion(.success(()))
                } catch {
                    completion(.failure(.unavailable))
                }
            }
        }
    }

    func logout(completion: @escaping (Bool) -> Void) {
        generation += 1
        let stamp = generation
        guard let session = try? credentials.storedAuthSession(), session.browserUser != nil else {
            invalidateLocalSession(completion: completion); return
        }
        api.post(path: "/api/auth/logout", body: RemoteEmptyBody(), accessToken: session.accessToken) {
            [weak self] (result: Result<[String: String], RemoteAPIError>) in
            guard let self, self.generation == stamp else { completion(false); return }
            if case .failure(let error) = result, !error.isUnauthorized { completion(false); return }
            self.invalidateLocalSession(completion: completion)
        }
    }

    func invalidateLocalSession(completion: @escaping (Bool) -> Void) {
        generation += 1
        credentials.clearAuthSession()
        completion(true)
    }

    func refreshAccountSession(completion: @escaping (Result<Void, Error>) -> Void) {
        // RemoteAuthService already tried the refresh token. Only a new sign-in can recover.
        completion(.failure(AccountSessionRefreshError.expired))
    }
}

private final class SystemLoginBrowser {
    private final class PresentationContext: NSObject, ASWebAuthenticationPresentationContextProviding {
        let window: UIWindow
        init(window: UIWindow) { self.window = window }
        func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window }
    }

    private var context: PresentationContext?
    private var session: ASWebAuthenticationSession?

    func present(_ url: URL, completion: @escaping (Result<URL, LoginError>) -> Void) {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        guard session == nil, let window = scenes.filter({ $0.activationState == .foregroundActive })
            .compactMap(\.keyWindow).first else { completion(.failure(.unavailable)); return }

        let handler: ASWebAuthenticationSession.CompletionHandler = { [weak self] callback, error in
            DispatchQueue.main.async {
                guard let self, self.session != nil else { return }
                self.session = nil
                self.context = nil
                if (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin {
                    completion(.failure(.cancelled))
                } else if let callback, error == nil {
                    completion(.success(callback))
                } else {
                    completion(.failure(.unavailable))
                }
            }
        }
        let browser: ASWebAuthenticationSession
        if #available(iOS 17.4, *) {
            browser = ASWebAuthenticationSession(url: url, callback: .customScheme(BrowserLoginRequest.scheme),
                                                 completionHandler: handler)
        } else {
            browser = ASWebAuthenticationSession(url: url, callbackURLScheme: BrowserLoginRequest.scheme,
                                                 completionHandler: handler)
        }
        context = PresentationContext(window: window)
        browser.presentationContextProvider = context
        browser.prefersEphemeralWebBrowserSession = true
        session = browser
        if !browser.start() {
            session = nil
            context = nil
            completion(.failure(.unavailable))
        }
    }
}
