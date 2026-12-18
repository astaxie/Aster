import SwiftUI

struct AccountClosureView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @AccessibilityFocusState private var agreementFocused: Bool
    @StateObject private var model: AccountClosureModel
    @ObservedObject private var client: LoginClient
    @State private var hasLoaded = false
    @State private var firstConfirmation = false
    @State private var secondConfirmation = false
    let close: () -> Void
    let back: () -> Void

    init(client: LoginClient, close: @escaping () -> Void, back: @escaping () -> Void) {
        self.client = client
        self.close = close
        self.back = back
        _model = StateObject(wrappedValue: AccountClosureModel(client: client))
    }

    var body: some View {
        VStack(spacing: 0) {
            ScrollViewReader { proxy in
                ScrollView(showsIndicators: false) {
                    VStack(alignment: .leading, spacing: 16) {
                        switch model.phase {
                        case .loading:
                            VStack(spacing: 8) {
                                AsterActivityIndicator().accessibilityHidden(true)
                                Text(L10n.text("closure.loading")).asterFont(.secondaryBody)
                            }
                            .accessibilityElement(children: .combine)
                            .frame(maxWidth: .infinity).padding(.top, 40)
                        case .failed:
                            Text(model.message ?? L10n.text("closure.network_error"))
                        case .success:
                            statusHeader(icon: .checkCircleFilled, color: AsterTheme.Colors.catalogSuccess,
                                         title: L10n.text("closure.success_title"),
                                         message: L10n.text("closure.success_message"))
                            if let error = client.errorMessage { errorLabel(error) }
                        case .blocked:
                            statusHeader(icon: .alertCircle, color: AsterTheme.Colors.catalogWarning,
                                         title: L10n.text("closure.blocked_title"),
                                         message: L10n.text("closure.blocked_message"))
                            VStack(alignment: .leading, spacing: 20) {
                                if let key = model.asterEligibility?.reasonKey {
                                    reason(L10n.text("closure.workspace"), message: L10n.text(key))
                                } else if model.sharedAccountBlocked {
                                    reason(L10n.text("closure.workspace"), message: L10n.text("closure.balance_error"))
                                }
                            }.padding(18)
                                .background(AsterTheme.Colors.elevatedSurface)
                                .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                                        .strokeBorder(AsterTheme.Colors.subtleBorder, lineWidth: 0.5)
                                        .allowsHitTesting(false)
                                )
                        case .ready, .submitting:
                            Text(L10n.text("closure.risk_title")).asterFont(.sectionTitle).fixedSize(horizontal: false, vertical: true)
                                .accessibilityAddTraits(.isHeader).padding(.bottom, 4)
                            riskCard(L10n.text("closure.workspace"), icon: "LaunchLogo", rows: [
                                L10n.text("closure.workspace_benefits"),
                                L10n.text("closure.related_data")
                            ])
                            ForEach(Array(model.risks.enumerated()), id: \.offset) { _, risk in
                                riskCard(risk.name, remoteIcon: risk.iconURL, rows: risk.tips)
                            }
                            Text(L10n.text("closure.notice_title")).asterFont(.cardTitle)
                                .accessibilityAddTraits(.isHeader)
                            Text(L10n.text("closure.notice"))
                                .asterFont(.secondaryBody).foregroundColor(AsterTheme.Colors.secondaryText)
                                .fixedSize(horizontal: false, vertical: true)
                            agreement.id("agreement")
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 12)
                    .padding(.bottom, 24)
                    .frame(maxWidth: AsterTheme.Metrics.contentWidth, alignment: .leading)
                    .frame(maxWidth: .infinity)
                }
                .onChange(of: model.message) { _ in
                    if model.needsAgreement {
                        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.2)) {
                            proxy.scrollTo("agreement", anchor: .center)
                        }
                        agreementFocused = true
                    }
                }
            }
            if model.phase == .ready || model.phase == .submitting {
                VStack(spacing: 0) {
                    Divider()
                    if let message = model.message, !model.needsAgreement {
                        errorLabel(message)
                            .padding(.horizontal, 20).padding(.top, 8)
                    }
                    Button {
                        if model.canConfirm() { firstConfirmation = true }
                    } label: {
                        HStack {
                            if model.phase == .submitting { AsterActivityIndicator() }
                            Text(model.phase == .submitting ? L10n.text("closure.submitting") : L10n.text("closure.submit")).asterFont(.buttonLabel)
                        }.frame(maxWidth: .infinity, minHeight: 48)
                    }.buttonStyle(ClosureActionStyle(color: AsterTheme.Colors.accountDeletionDanger))
                        .padding(.horizontal, 20).padding(.vertical, 12)
                        .disabled(model.phase == .submitting)
                }.frame(maxWidth: AsterTheme.Metrics.contentWidth)
                    .frame(maxWidth: .infinity)
            } else if model.phase == .blocked || model.phase == .success {
                resultAction
            }
        }
        .foregroundColor(AsterTheme.Colors.primaryText)
        .background(AsterTheme.Colors.groupedCanvas)
        .onAppear {
            client.isAccountClosurePresented = true
            if !hasLoaded { hasLoaded = true; model.load() }
        }
        .onDisappear { client.isAccountClosurePresented = false }
        .onChange(of: model.phase) { phase in
            if phase == .failed {
                DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
                    if model.phase == .failed && client.isAccountClosurePresented { back() }
                }
            }
        }
        .asterAlert(isPresented: $firstConfirmation) {
            AsterAlert(title: Text(L10n.text("closure.confirm_title")),
                message: Text(L10n.text("closure.confirm_message")),
                primaryButton: .destructive(Text(L10n.text("closure.continue"))) { secondConfirmation = true },
                secondaryButton: .cancel())
        }
        .overlay {
            Color.clear.frame(width: 0, height: 0)
                .asterAlert(isPresented: $secondConfirmation) {
                    AsterAlert(title: Text(L10n.text("closure.confirm_final_title")),
                        message: Text(L10n.text("closure.confirm_final_message")),
                        primaryButton: .destructive(Text(L10n.text("closure.confirm_final"))) { model.submit() },
                        secondaryButton: .cancel())
                }
        }
    }

    private var agreement: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .center, spacing: 0) {
                Button {
                    model.accepted.toggle()
                    if model.needsAgreement { model.message = nil; model.needsAgreement = false }
                } label: {
                    ZStack {
                        RoundedRectangle(cornerRadius: 3)
                            .fill(model.accepted ? AsterTheme.Colors.pickerSelectedSurface : AsterTheme.Colors.elevatedSurface)
                        RoundedRectangle(cornerRadius: 3)
                            .stroke(model.accepted ? AsterTheme.Colors.catalogAccent : AsterTheme.Colors.secondaryText, lineWidth: 1)
                        if model.accepted {
                            AsterIcon(.check, size: 13).foregroundColor(AsterTheme.Colors.catalogAccent)
                        }
                    }.frame(width: 18, height: 18)
                        .frame(width: 44, height: 44).contentShape(Rectangle())
                }.buttonStyle(ClosureAgreementStyle())
                    .accessibilityLabel(L10n.text("closure.accept"))
                    .accessibilityValue(model.accepted ? L10n.text("closure.selected") : L10n.text("closure.unselected"))
                    .accessibilityFocused($agreementFocused)
                Text(L10n.text("closure.accept"))
                    .asterFont(.secondaryBody)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            if model.needsAgreement, let message = model.message { errorLabel(message) }
        }.disabled(model.phase == .submitting)
    }

    private var resultAction: some View {
        VStack(spacing: 0) {
            Divider()
            Button {
                if model.phase == .blocked {
                    back()
                } else {
                    client.login { result in if case .success = result { close() } }
                }
            } label: {
                HStack {
                    if client.isLoginInProgress { AsterActivityIndicator() }
                    Text(model.phase == .blocked ? L10n.text("common.back") :
                            (client.isLoginInProgress ? L10n.text("closure.login_progress") : L10n.text("closure.login")))
                        .asterFont(.cardTitle).fixedSize(horizontal: false, vertical: true)
                }.frame(maxWidth: .infinity, minHeight: 48)
            }.buttonStyle(ClosureActionStyle(color: AsterTheme.Colors.catalogAccent,
                                             primary: model.phase == .blocked))
                .disabled(client.isLoginInProgress)
                .padding(.horizontal, 20).padding(.vertical, 12)
        }.frame(maxWidth: AsterTheme.Metrics.contentWidth)
            .frame(maxWidth: .infinity)
    }

    private func statusHeader(icon: AsterIconName, color: Color, title: String, message: String) -> some View {
        VStack(spacing: 14) {
            AsterIcon(icon, size: 40).foregroundColor(color)
                .frame(width: 72, height: 72).background(color.opacity(0.1)).clipShape(Circle())
            Text(title).asterFont(.sectionTitle).accessibilityAddTraits(.isHeader)
            Text(message).asterFont(.body).foregroundColor(AsterTheme.Colors.secondaryText)
        }.multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity).padding(.vertical, 24)
    }

    private func reason(_ title: String, message: String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).asterFont(.cardTitle).accessibilityAddTraits(.isHeader)
            Text(message).asterFont(.secondaryBody).foregroundColor(AsterTheme.Colors.secondaryText)
        }.fixedSize(horizontal: false, vertical: true)
    }

    private func errorLabel(_ message: String) -> some View {
        Text(message).asterFont(.secondaryBody).foregroundColor(AsterTheme.Colors.accountDeletionDanger)
            .fixedSize(horizontal: false, vertical: true)
    }

    private func riskCard(_ title: String, icon: String? = nil, remoteIcon: URL? = nil, rows: [String]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            cardHeader(title, icon: icon, remoteIcon: remoteIcon)
            Divider()
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in warning(row) }
        }.padding(18).frame(maxWidth: .infinity, alignment: .leading)
            .background(AsterTheme.Colors.elevatedSurface)
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .strokeBorder(AsterTheme.Colors.subtleBorder, lineWidth: 0.5)
                    .allowsHitTesting(false)
            )
    }

    private func cardHeader(_ title: String, icon: String?, remoteIcon: URL?) -> some View {
        HStack(spacing: 12) {
            if let icon {
                Image(icon).resizable().scaledToFit().frame(width: 24, height: 24).accessibilityHidden(true)
            } else if let remoteIcon {
                AsyncImage(url: remoteIcon) { phase in
                    if let image = phase.image {
                        image.resizable().scaledToFit()
                    } else {
                        Image(systemName: "square.grid.2x2").foregroundColor(AsterTheme.Colors.secondaryText)
                    }
                }
                .frame(width: 24, height: 24)
                .accessibilityHidden(true)
            }
            Text(title).asterFont(.cardTitle).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
        }
    }

    private func warning(_ text: String) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Text("·").asterFont(.emphasis).foregroundColor(AsterTheme.Colors.secondaryText).accessibilityHidden(true)
            Text(text).asterFont(.secondaryBody).fixedSize(horizontal: false, vertical: true)
        }
    }
}

private struct ClosureAgreementStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.opacity(configuration.isPressed ? 0.65 : 1)
    }
}

private struct ClosureActionStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled
    let color: Color
    var primary = false

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .multilineTextAlignment(.center)
            .padding(.horizontal, 16).padding(.vertical, 4)
            .foregroundColor(primary ? AsterTheme.Colors.primaryActionText : color)
            .background(primary ? AsterTheme.Colors.primaryActionSurface : color.opacity(configuration.isPressed ? 0.16 : 0.08))
            .clipShape(RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(primary ? Color.clear : color.opacity(0.2), lineWidth: 1))
            .opacity(isEnabled ? (primary && configuration.isPressed ? 0.8 : 1) : 0.55)
    }
}
