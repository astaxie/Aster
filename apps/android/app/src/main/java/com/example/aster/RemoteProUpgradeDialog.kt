package com.example.aster

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

internal data class RemoteProUpgrade(val message: String, val checkout: CreditCheckout? = null)

internal fun remoteProUpgrade(profile: ProfileContent?, language: AppLanguage): RemoteProUpgrade {
    val plan = profile?.plan
    if (plan != null && !plan.isBasic) {
        return RemoteProUpgrade(L10n.source("当前账号已是 Pro。请重新检查远程权限。", language))
    }
    val message = plan?.upgradeMessage(language, profile.creditCheckoutEnabled)
        ?: return RemoteProUpgrade(L10n.source("暂时无法获取升级条件，请稍后重试。", language))
    val checkout = profile.takeIf { plan.canUpgrade && it.creditCheckoutEnabled == true }
    return RemoteProUpgrade(message, checkout)
}

@Composable
internal fun RemoteProUpgradeDialog(
    profile: ProfileContent?,
    loading: Boolean,
    language: AppLanguage,
    onDismiss: () -> Unit,
    onRetry: () -> Unit,
) {
    val offer = if (loading) null else remoteProUpgrade(profile, language)
    val checkout = creditCheckoutAction(offer?.checkout, language)
    val retryLabel = L10n.source("重新检查权限", language)
    AsterAlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(L10n.source(DesktopTaskAvailability.PRO_REQUIRED.title, language)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (profile?.plan?.isBasic != false) {
                    Text(L10n.source(DesktopTaskAvailability.PRO_REQUIRED.subtitle(cloud = false, other = false), language))
                }
                Text(offer?.message ?: L10n.source("正在检查当前账号的 Pro 权限…", language))
                if (checkout != null) {
                    Text(L10n.source("请在浏览器中使用当前账号充值。返回 App 后会自动检查远程权限。", language),
                        style = AsterTypography.SecondaryBody)
                    TextButton(onClick = onRetry) { Text(retryLabel) }
                }
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(L10n.source("稍后", language), style = AsterTypography.ButtonLabel)
            }
        },
        confirmButton = {
            AsterPrimaryButton(onClick = checkout ?: onRetry, enabled = !loading) {
                Text(if (checkout == null) retryLabel else usageText("upgrade_action", language),
                    style = AsterTypography.ButtonLabel)
            }
        },
    )
}
