package com.example.aster

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
internal fun RemoteCreditsExhaustedCard(isHistorical: Boolean = false, message: String? = null, onPurchase: (() -> Unit)? = null) {
    val dark = isAsterInDarkTheme()
    val surfaceColor = if (dark) AsterColors.DarkCreditNoticeSurface else AsterColors.CreditNoticeSurface
    val borderColor = if (dark) AsterColors.DarkCreditNoticeBorder else AsterColors.CreditNoticeBorder
    val goldColor = if (dark) AsterColors.DarkCreditGold else AsterColors.CreditGold
    if (isHistorical) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.CenterStart) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = surfaceColor,
                border = BorderStroke(0.75.dp, borderColor),
            ) {
                Row(
                    Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    AsterIcon(AsterIconName.PointsStack, 15.dp, tint = goldColor)
                    Text(
                        L10n.source("积分不足"),
                        color = processTextColor(),
                        style = AsterTypography.Caption,
                    )
                }
            }
        }
        return
    }
    Surface(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(16.dp),
        color = surfaceColor,
        border = BorderStroke(0.75.dp, borderColor)) {
        Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.Top) {
            Surface(shape = CircleShape, modifier = Modifier.size(44.dp),
                color = if (dark) AsterColors.DarkCreditGoldSurface else AsterColors.CreditGoldSurface) {
                Box(contentAlignment = Alignment.Center) {
                    AsterIcon(AsterIconName.PointsStack, 26.dp, tint = goldColor)
                }
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(L10n.source("积分不足"),
                    color = conversationTextColor(),
                    style = AsterTypography.CardTitle)
                Text(message ?: L10n.source("当前可用积分不足，暂时无法继续此任务。"),
                    color = processTextColor(),
                    style = AsterTypography.SecondaryBody)
                if (onPurchase != null) {
                    Button(onClick = onPurchase, colors = primaryActionButtonColors()) {
                        Text(L10n.source("查看套餐"), style = AsterTypography.ButtonLabel)
                    }
                }
            }
        }
    }
}
