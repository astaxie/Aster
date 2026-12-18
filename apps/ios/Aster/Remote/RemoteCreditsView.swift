import SwiftUI

/// Non-interactive metadata beside the reply timestamp and model, matching desktop.
struct RemoteCreditsLabel: View {
    let credits: TurnCreditsDisplay

    init(turn: RemoteTurnUsage) {
        self.credits = turn.display
    }

    init(credits: TurnCreditsDisplay) {
        self.credits = credits
    }

    var body: some View {
        HStack(spacing: 4) {
            AsterIcon(.creditsConsumed, size: 14)
                .accessibilityHidden(true)
            if credits.displayCreditsUsed != nil {
                Text(verbatim: credits.formattedFooterValue)
                    .monospacedDigit()
            } else {
                Text(credits.statusLabel)
            }
        }
        .asterFont(.caption)
        .foregroundColor(AsterTheme.Colors.secondaryText)
        .lineLimit(1)
        .fixedSize(horizontal: true, vertical: false)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(Text(L10n.text("usage.credits") + " " + credits.formattedFooterValue))
        .accessibilityValue(Text(credits.statusLabel))
        .accessibilityIdentifier("credits.turn")
    }
}
