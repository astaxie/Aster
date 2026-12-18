import XCTest

@MainActor final class AccountSessionRecoveryTests: XCTestCase {
    private let user = LoginUser(userID: "urs-a", providerUserID: "yid-a", phone: nil, nickname: nil, avatarURL: nil)
    private var session: URLSession!
    override func tearDown() {
        session?.invalidateAndCancel()
        RemoteURLProtocolStub.reset()
        super.tearDown()
    }
    private func service(_ store: RecoveryCredentials = RecoveryCredentials(), refresh: RecoveryRefresher? = nil) -> RemoteAuthService {
        session = RemoteURLProtocolStub.session()
        return RemoteAuthService(api: RemoteAPIClient(baseURL: URL(string: "https://example.test")!, session: session),
                                 credentials: store, accountRefresh: refresh)
    }
    private func exchange() -> RemoteURLProtocolStub.Stub {
        .init(statusCode: 200, data: Data(#"{"code":0,"data":{"accessToken":"new-access","refreshToken":"new-refresh","user":{"userId":"1","yid":"yid-a"}}}"#.utf8))
    }
    func testCachedJWTDoesNotTouchAccountOrNetwork() {
        let store = RecoveryCredentials(); store.value = .init(ownerKey: "yid-a", accessToken: "cached", refreshToken: "refresh")
        let refresh = RecoveryRefresher(); let auth = service(store, refresh: refresh)
        auth.accessToken(for: user) { XCTAssertEqual(try? $0.get(), "cached") }
        XCTAssertEqual(refresh.calls, 0)
    }
    func testBrowserIdentityRestoresOnlyItsOwnBusinessSession() {
        let employee = LoginUser(usesBrowserSession: true, userID: "72", providerUserID: user.providerUserID,
                                 phone: nil, nickname: nil, avatarURL: nil)
        let owner = RemoteAuthService.ownerKey(for: employee)
        XCTAssertNotEqual(owner, RemoteAuthService.ownerKey(for: user))
        let store = RecoveryCredentials()
        store.value = .init(ownerKey: owner, accessToken: "employee-access", refreshToken: "employee-refresh")
        let auth = service(store)
        auth.accessToken(for: employee) { XCTAssertEqual(try? $0.get(), "employee-access") }
    }

    func testBrowserLoginCallbackIsBoundToTheRequestAndExactRedirect() throws {
        let request = BrowserLoginRequest()
        let url = try XCTUnwrap(request.url)
        XCTAssertEqual(url.host, AppConfiguration.apiBaseURL.host)
        XCTAssertEqual(url.scheme, "https")
        XCTAssertEqual(url.path, "/login")
        let items = try XCTUnwrap(URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems)
        XCTAssertEqual(items.first { $0.name == "source" }?.value, "aster")
        XCTAssertEqual(items.first { $0.name == "redirect_uri" }?.value, "aster://auth/callback")
        let state = try XCTUnwrap(items.first { $0.name == "state" }?.value)
        XCTAssertEqual(state.count, 32)
        let query = "?state=\(state)&code=once"
        let valid = try XCTUnwrap(URL(string: "aster://auth/callback" + query))
        XCTAssertEqual(request.authorizationCode(from: valid), "once")
        XCTAssertNil(BrowserLoginRequest().authorizationCode(from: valid))
        for address in ["other://auth/callback", "aster://other/callback", "aster://auth/callback/",
                        "aster://user@auth/callback", "aster://auth:1234/callback"] {
            XCTAssertNil(request.authorizationCode(from: try XCTUnwrap(URL(string: address + query))))
        }
        for suffix in ["&code=twice", "&state=\(state)", "#fragment"] {
            XCTAssertNil(request.authorizationCode(from: try XCTUnwrap(URL(string: valid.absoluteString + suffix))))
        }
    }

    func testBrowserLoginCoalescesTapsAndCanRetryAfterCancellation() {
        var presentations = 0
        var respond: ((Result<URL, LoginError>) -> Void)?
        let login = LoginClient(provider: BrowserLoginProvider(credentials: RecoveryCredentials()) { _, finish in
            presentations += 1
            respond = finish
        })
        var completions = 0
        login.login { _ in completions += 1 }
        login.checkAndLogin { _ in completions += 1 }
        XCTAssertTrue(login.isLoginInProgress)
        XCTAssertEqual(presentations, 1)
        respond?(.failure(.cancelled))
        XCTAssertEqual(completions, 2)
        XCTAssertNil(login.errorMessage)
        XCTAssertFalse(login.isLoginInProgress)
        login.login { _ in }
        XCTAssertEqual(presentations, 2)
        respond?(.success(URL(string: "aster://auth/callback?state=wrong&code=once")!))
        XCTAssertEqual(login.errorMessage, LoginError.invalidResponse.localizedDescription)
        XCTAssertFalse(login.isLoggedIn)
    }

    func testBrowserLoginExchangesRestoresRefreshesAndRevokesTheSameSession() async throws {
        let store = RecoveryCredentials()
        session = RemoteURLProtocolStub.session()
        let api = RemoteAPIClient(baseURL: URL(string: "https://example.test")!, session: session)
        let provider = BrowserLoginProvider(api: api, credentials: store) { url, finish in
            let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
            guard let state = items?.first(where: { $0.name == "state" })?.value else {
                XCTFail("Missing state"); finish(.failure(.invalidResponse)); return
            }
            finish(.success(URL(string: "aster://auth/callback?state=\(state)&code=once")!))
        }
        RemoteURLProtocolStub.install { request in
            XCTAssertEqual(request.httpMethod, "POST")
            let body = try JSONDecoder().decode([String: String].self, from: RemoteURLProtocolStub.bodyData(for: request))
            let data: String
            switch request.url?.path {
            case "/api/auth/exchange":
                XCTAssertEqual(body, ["authCode": "once"])
                data = #"{"accessToken":"access","refreshToken":"refresh","user":{"userId":"73","nickname":"Guest"}}"#
            case "/api/auth/refresh":
                XCTAssertEqual(body, ["refreshToken": "refresh"])
                data = #"{"accessToken":"rotated","refreshToken":"next"}"#
            case "/api/auth/logout":
                XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer rotated")
                XCTAssertTrue(body.isEmpty)
                data = "{}"
            default:
                XCTFail("Unexpected request"); throw URLError(.badURL)
            }
            return .init(statusCode: 200, data: Data("{\"code\":0,\"data\":\(data)}".utf8))
        }
        let client = LoginClient(provider: provider)
        try await withCheckedThrowingContinuation { continuation in
            client.login { continuation.resume(with: $0) }
        }
        let user = try XCTUnwrap(client.currentUser)
        XCTAssertTrue(user.usesBrowserSession)
        XCTAssertEqual(store.value?.ownerKey, RemoteAuthService.browserOwnerKey("73"))
        let auth = RemoteAuthService(api: api, credentials: store, accountRefresh: client)
        let rotated = try await withCheckedThrowingContinuation { continuation in
            auth.refreshAccessToken(for: user) { continuation.resume(with: $0) }
        }
        XCTAssertEqual(rotated, "rotated")
        store.value = try JSONDecoder().decode(RemoteAuthSession.self, from: JSONEncoder().encode(store.value))
        let restored = LoginClient(provider: BrowserLoginProvider(api: api, credentials: store))
        XCTAssertEqual(restored.currentUser?.displayName, "Guest")
        try await withCheckedThrowingContinuation { continuation in
            restored.logout { continuation.resume(with: $0) }
        }
        XCTAssertNil(store.value)
        XCTAssertFalse(restored.isLoggedIn)
    }

    func testMissingBrowserTokensReturnToLoginWithoutTryingPhoneCookies() async {
        let employee = LoginUser(usesBrowserSession: true, userID: "72", providerUserID: user.providerUserID,
                                 phone: nil, nickname: nil, avatarURL: nil)
        let provider = RecoveryLoginProvider(user: employee)
        provider.result = .failure(AccountSessionRefreshError.expired)
        let login = LoginClient(provider: provider)
        session = RemoteURLProtocolStub.session()
        let auth = RemoteAuthService(api: RemoteAPIClient(baseURL: URL(string: "https://example.test")!, session: session),
                                     credentials: RecoveryCredentials(), accountRefresh: login)
        RemoteURLProtocolStub.install { _ in
            XCTFail("A browser identity without tokens must return to sign-in")
            return .init(statusCode: 401, data: Data())
        }
        let expired = expectation(description: "session expired")
        auth.accessToken(for: employee) { result in
            if case .failure(let error) = result { XCTAssertEqual(error as? AccountSessionRefreshError, .expired) }
            else { XCTFail("Expected session expiry") }
            expired.fulfill()
        }
        await fulfillment(of: [expired], timeout: 2)
        XCTAssertTrue(login.requiresMandatoryLogin)
        XCTAssertEqual(provider.invalidations, 1)
    }

    func testNormalJWTRefreshDoesNotRefreshAccount() async {
        let store = RecoveryCredentials(); store.value = .init(ownerKey: "yid-a", accessToken: "old", refreshToken: "refresh")
        let refresh = RecoveryRefresher(); let auth = service(store, refresh: refresh)
        RemoteURLProtocolStub.install { request in
            XCTAssertEqual(request.url?.path, "/api/auth/refresh")
            return .init(statusCode: 200, data: Data(#"{"code":0,"data":{"accessToken":"jwt-new","refreshToken":"refresh-new"}}"#.utf8))
        }
        let done = expectation(description: "jwt")
        auth.refreshAccessToken(for: user) { XCTAssertEqual(try? $0.get(), "jwt-new"); done.fulfill() }
        await fulfillment(of: [done], timeout: 2)
        XCTAssertEqual(refresh.calls, 0)
        XCTAssertEqual(store.value?.refreshToken, "refresh-new")
    }
    func testRejectedCallbackRefreshesOnceAndJoinsConcurrentInitialRequests() async {
        let store = RecoveryCredentials(); let refresh = RecoveryRefresher(); let auth = service(store, refresh: refresh)
        var callbacks = 0
        RemoteURLProtocolStub.install { request in
            if request.url?.path == "/api/auth/callback" {
                callbacks += 1
                return .init(statusCode: 200, data: Data((callbacks == 1
                    ? #"{"code":-1,"message":"未获取到用户信息"}"#
                    : #"{"code":0,"data":{"authCode":"code"}}"#).utf8))
            }
            XCTAssertEqual(request.url?.path, "/api/auth/exchange")
            return self.exchange()
        }
        let first = expectation(description: "first"), second = expectation(description: "second")
        auth.accessToken(for: user) { XCTAssertEqual(try? $0.get(), "new-access"); first.fulfill() }
        auth.accessToken(for: user) { XCTAssertEqual(try? $0.get(), "new-access"); second.fulfill() }
        await fulfillment(of: [first, second], timeout: 2)
        XCTAssertEqual(callbacks, 2)
        XCTAssertEqual(refresh.calls, 1)
        XCTAssertEqual(store.value?.ownerKey, "yid-a")
    }
    func testRejectedJWTFallsBackToCookieThenPersistentTicket() async {
        let store = RecoveryCredentials(); store.value = .init(ownerKey: "yid-a", accessToken: "old", refreshToken: "old-refresh")
        let refresh = RecoveryRefresher(); let auth = service(store, refresh: refresh)
        var paths = [String](), callbacks = 0
        RemoteURLProtocolStub.install { request in
            let path = request.url!.path; paths.append(path)
            if path == "/api/auth/refresh" { return .init(statusCode: 401, data: Data(#"{"code":40101}"#.utf8)) }
            if path == "/api/auth/callback" {
                callbacks += 1
                return .init(statusCode: 200, data: Data((callbacks == 1 ? #"{"code":-1,"message":"未获取到用户信息"}"# : #"{"code":0,"data":{"authCode":"c"}}"#).utf8))
            }
            return self.exchange()
        }
        let done = expectation(description: "recovered")
        auth.refreshAccessToken(for: user) { XCTAssertEqual(try? $0.get(), "new-access"); done.fulfill() }
        await fulfillment(of: [done], timeout: 2)
        XCTAssertEqual(paths, ["/api/auth/refresh", "/api/auth/callback", "/api/auth/callback", "/api/auth/exchange"])
        XCTAssertEqual(refresh.calls, 1)
    }
    func testSecondCallbackRejectionStopsWithoutLoop() async {
        let refresh = RecoveryRefresher(); let auth = service(refresh: refresh)
        var count = 0
        RemoteURLProtocolStub.install { _ in
            count += 1
            return .init(statusCode: 200, data: Data(#"{"code":-1,"message":"未获取到用户信息"}"#.utf8))
        }
        let done = expectation(description: "rejected")
        auth.accessToken(for: user) { if case .success = $0 { XCTFail() }; done.fulfill() }
        await fulfillment(of: [done], timeout: 2)
        XCTAssertEqual(count, 2); XCTAssertEqual(refresh.calls, 1)
    }
    func testServerFailureDoesNotRefreshOrClearLogin() async {
        let refresh = RecoveryRefresher(); let auth = service(refresh: refresh)
        RemoteURLProtocolStub.install { _ in .init(statusCode: 503, data: Data(#"{"code":500,"message":"Unavailable"}"#.utf8)) }
        let done = expectation(description: "failed")
        auth.accessToken(for: user) { if case .success = $0 { XCTFail() }; done.fulfill() }
        await fulfillment(of: [done], timeout: 2)
        XCTAssertEqual(refresh.calls, 0)
    }

    func testExchange500CompletesConcurrentCallersWithoutAccountRefreshOrLoop() async {
        let store = RecoveryCredentials(), refresh = RecoveryRefresher()
        let auth = service(store, refresh: refresh)
        var paths: [String] = []
        RemoteURLProtocolStub.install { request in
            paths.append(request.url!.path)
            XCTAssertNil(request.value(forHTTPHeaderField: "Authorization"))
            let body = try JSONSerialization.jsonObject(with: RemoteURLProtocolStub.bodyData(for: request)) as? [String: String]
            switch request.url?.path {
            case "/api/auth/callback":
                XCTAssertEqual(Set(body?.keys.map { $0 } ?? []), ["source", "username"])
                XCTAssertEqual(body?["source"], "electron")
                return .init(statusCode: 200, data: Data(#"{"code":0,"data":{"authCode":"one-time-code"}}"#.utf8))
            case "/api/auth/exchange":
                XCTAssertEqual(body, ["authCode": "one-time-code"])
                return .init(statusCode: 500, data: Data(#"{"code":500,"message":"Internal server error","data":null}"#.utf8))
            default: XCTFail("Must not request devices before authentication succeeds"); throw URLError(.badURL)
            }
        }
        let first = expectation(description: "first exchange failure")
        let second = expectation(description: "shared exchange failure")
        let check: (Result<String, Error>) -> Void = { result in
            guard case .failure(let error) = result,
                  case let RemoteAPIError.server(status, code, _, _) = error else { return XCTFail("Expected actual HTTP error") }
            XCTAssertEqual(status, 500)
            XCTAssertEqual(code, 500)
        }
        auth.accessToken(for: user) { check($0); first.fulfill() }
        auth.accessToken(for: user) { check($0); second.fulfill() }
        await fulfillment(of: [first, second], timeout: 2)
        XCTAssertEqual(paths, ["/api/auth/callback", "/api/auth/exchange"])
        XCTAssertEqual(refresh.calls, 0)
        XCTAssertNil(store.value)
    }

    func testProfile500PreservesExistingBusinessJWTWithoutReauthentication() async {
        let store = RecoveryCredentials()
        store.value = .init(ownerKey: "yid-a", accessToken: "cached", refreshToken: "existing-refresh")
        let refresh = RecoveryRefresher(), auth = service(store, refresh: refresh)
        let provider = APIProfileContentProvider(api: RemoteAPIClient(baseURL: URL(string: "https://example.test")!, session: session), auth: auth)
        var paths: [String] = []
        RemoteURLProtocolStub.install { request in
            paths.append(request.url!.path)
            XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer cached")
            return .init(statusCode: 500, data: Data(#"{"code":500,"message":"Internal server error","data":null}"#.utf8))
        }
        let done = expectation(description: "profile server error")
        provider.fetchProfileContent(for: user) { result in
            if case .success = result { XCTFail("Must not fabricate profile success") }
            done.fulfill()
        }
        await fulfillment(of: [done], timeout: 2)
        XCTAssertEqual(paths, ["/api/user/profile-summary"])
        XCTAssertEqual(store.value?.accessToken, "cached")
        XCTAssertEqual(store.value?.refreshToken, "existing-refresh")
        XCTAssertEqual(refresh.calls, 0)
    }

    func testLogoutCompletesWaitersAndLateAccountRefreshCannotSaveTokens() async {
        let store = RecoveryCredentials(), refresh = RecoveryRefresher(); refresh.hold = true
        let auth = service(store, refresh: refresh)
        RemoteURLProtocolStub.install { _ in .init(statusCode: 200, data: Data(#"{"code":-1,"message":"未获取到用户信息"}"#.utf8)) }
        let waiting = expectation(description: "refresh entered")
        refresh.started = { waiting.fulfill() }
        let done = expectation(description: "cancelled")
        auth.accessToken(for: user) {
            guard case .failure(let error) = $0 else { XCTFail(); return }
            XCTAssertEqual(error as? AccountSessionRefreshError, .cancelled); done.fulfill()
        }
        await fulfillment(of: [waiting], timeout: 2)
        auth.clearLocalSession()
        refresh.pending?(.success(()))
        await fulfillment(of: [done], timeout: 2)
        XCTAssertNil(store.value)
    }
    func testExplicitExpiryClearsLocalLoginAndShowsPrompt() {
        let provider = RecoveryLoginProvider(user: user)
        let login = LoginClient(provider: provider)
        provider.result = .failure(AccountSessionRefreshError.expired)
        login.refreshAccountSession(for: user) { if case .success = $0 { XCTFail() } }
        XCTAssertNil(login.currentUser)
        XCTAssertTrue(login.isSessionExpired)
        XCTAssertEqual(provider.invalidations, 1)
        XCTAssertEqual(provider.logouts, 0)
    }
    func testNetworkFailureRetainsUserAndNeverInvalidatesLocalSession() {
        let provider = RecoveryLoginProvider(user: user); provider.result = .failure(URLError(.timedOut))
        let login = LoginClient(provider: provider)
        login.refreshAccountSession(for: user) { if case .success = $0 { XCTFail() } }
        XCTAssertNotNil(login.currentUser); XCTAssertFalse(login.isSessionExpired)
        XCTAssertEqual(provider.invalidations, 0)
    }
    func testLateExpiryCannotClearNewlySignedInAccount() {
        let provider = RecoveryLoginProvider(user: user); provider.hold = true
        let login = LoginClient(provider: provider)
        login.refreshAccountSession(for: user) { _ in }
        provider.currentUser = LoginUser(userID: "urs-b", providerUserID: "yid-b", phone: nil, nickname: nil, avatarURL: nil)
        login.login { _ in }
        provider.pending?(.failure(AccountSessionRefreshError.expired))
        XCTAssertEqual(login.currentUser?.providerUserID, "yid-b")
        XCTAssertFalse(login.isSessionExpired)
        XCTAssertEqual(provider.invalidations, 0)
    }
    func testJWTRefreshServerFailureKeepsStoredCredentials() async {
        let store = RecoveryCredentials(); store.value = .init(ownerKey: "yid-a", accessToken: "old", refreshToken: "old-refresh")
        let refresh = RecoveryRefresher(); let auth = service(store, refresh: refresh)
        RemoteURLProtocolStub.install { request in
            XCTAssertEqual(request.url?.path, "/api/auth/refresh")
            return .init(statusCode: 503, data: Data(#"{"code":500}"#.utf8))
        }
        let done = expectation(description: "transient")
        auth.refreshAccessToken(for: user) { if case .success = $0 { XCTFail() }; done.fulfill() }
        await fulfillment(of: [done], timeout: 2)
        XCTAssertEqual(store.value?.refreshToken, "old-refresh")
        XCTAssertEqual(refresh.calls, 0)
    }
    func testLateExpiryAfterManualLogoutDoesNotShowExpiredPrompt() {
        let provider = RecoveryLoginProvider(user: user); provider.hold = true
        let login = LoginClient(provider: provider)
        login.refreshAccountSession(for: user) { _ in }
        login.logout { _ in }
        provider.pending?(.failure(AccountSessionRefreshError.expired))
        XCTAssertFalse(login.isSessionExpired)
        XCTAssertEqual(provider.invalidations, 0)
    }
    func testLateLogoutCannotClearNewLoginEvenForTheSameOwner() {
        let provider = RecoveryLoginProvider(user: user)
        provider.holdLogout = true
        let login = LoginClient(provider: provider)
        var cancelled = false
        login.logout { if case .failure(.cancelledOrFailed) = $0 { cancelled = true } }
        login.login { _ in }
        provider.pendingLogout?(true)
        XCTAssertEqual(login.currentUser?.providerUserID, user.providerUserID)
        XCTAssertTrue(cancelled)
    }

    func testMandatoryLoginGateTracksAvailabilitySignInAndAccountClosure() {
        let publicClient = LoginClient(provider: BrowserLoginProvider(credentials: RecoveryCredentials()))
        XCTAssertFalse(publicClient.requiresMandatoryLogin)

        let provider = RecoveryLoginProvider(user: nil)
        let client = LoginClient(provider: provider)
        XCTAssertTrue(client.requiresMandatoryLogin)

        client.isAccountClosurePresented = true
        XCTAssertFalse(client.requiresMandatoryLogin)
        client.isAccountClosurePresented = false
        XCTAssertTrue(client.requiresMandatoryLogin)

        provider.currentUser = user
        NotificationCenter.default.post(name: provider.stateChangeNotifications[0], object: provider)
        XCTAssertFalse(client.requiresMandatoryLogin)

        provider.result = .failure(AccountSessionRefreshError.expired)
        client.refreshAccountSession(for: user) { _ in }
        XCTAssertTrue(client.requiresMandatoryLogin)
        XCTAssertTrue(client.isSessionExpired)

        provider.currentUser = user
        NotificationCenter.default.post(name: provider.stateChangeNotifications[0], object: provider)
        XCTAssertFalse(client.requiresMandatoryLogin)
        XCTAssertFalse(client.isSessionExpired)
    }
}

private final class RecoveryCredentials: RemoteAuthSessionStoring {
    var value: RemoteAuthSession?
    func storedAuthSession() throws -> RemoteAuthSession? { value }
    func authSession(for ownerKey: String) throws -> RemoteAuthSession? { value?.ownerKey == ownerKey ? value : nil }
    func save(authSession: RemoteAuthSession) throws { value = authSession }
    func clearAuthSession() { value = nil }
}
private final class RecoveryRefresher: AccountSessionRefreshing {
    var calls = 0, hold = false
    var started: (() -> Void)?
    var pending: ((Result<Void, Error>) -> Void)?
    func refreshAccountSession(for user: LoginUser, completion: @escaping (Result<Void, Error>) -> Void) {
        calls += 1
        if hold { pending = completion; started?() } else { completion(.success(())) }
    }
}
private final class RecoveryLoginProvider: LoginProviding {
    let requiresMandatoryLogin = true
    var currentUser: LoginUser?
    let stateChangeNotifications = [Notification.Name("RecoveryLoginProvider." + UUID().uuidString)]
    var result: Result<Void, Error> = .success(())
    var hold = false
    var pending: ((Result<Void, Error>) -> Void)?
    var invalidations = 0, logouts = 0
    var holdLogout = false
    var pendingLogout: ((Bool) -> Void)?
    init(user: LoginUser?) { currentUser = user }
    func login(completion: @escaping (Result<Void, LoginError>) -> Void) { completion(.success(())) }
    func logout(completion: @escaping (Bool) -> Void) {
        logouts += 1
        if holdLogout { pendingLogout = completion }
        else { currentUser = nil; completion(true) }
    }
    func invalidateLocalSession(completion: @escaping (Bool) -> Void) {
        invalidations += 1
        currentUser = nil
        NotificationCenter.default.post(name: stateChangeNotifications[0], object: self)
        completion(true)
    }
    func refreshAccountSession(completion: @escaping (Result<Void, Error>) -> Void) {
        if hold { pending = completion } else { completion(result) }
    }
}
