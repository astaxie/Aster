package com.example.aster

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
internal fun HelpFeedbackScreen(language: AppLanguage, modifier: Modifier = Modifier, onFeedback: () -> Unit) {
    fun t(zh: String, en: String) = feedbackText(zh, en, language)
    val dark = isAsterInDarkTheme()
    val surface = profileCanvas()
    val primary = if (dark) AsterColors.DarkPrimaryText else AsterColors.PrimaryText
    val secondary = if (dark) AsterColors.DarkCatalogSecondaryText else AsterColors.CatalogSecondaryText
    val context = LocalContext.current
    var showLinkError by remember { mutableStateOf(false) }

    fun openWebsite() {
        val analytics = AppAnalytics.begin(RLogAction.HELP, "operation" to "open_site", "page" to "help")
        try {
            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(ASTER_ORIGIN)))
            analytics.record("end", "accepted")
        } catch (_: android.content.ActivityNotFoundException) {
            analytics.record("end", "failed")
            showLinkError = true
        }
    }

    @Composable fun Labels(title: String, description: String, modifier: Modifier = Modifier) {
        Column(modifier, verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(title, color = primary, style = AsterTypography.Body.copy(fontSize = 15.sp))
            Text(description, color = secondary, style = AsterTypography.Caption)
        }
    }
    @Composable fun ActionRow(title: String, description: String, icon: Int = R.drawable.profile_book, external: Boolean = false, action: () -> Unit) {
        val interaction = remember { MutableInteractionSource() }
        val pressed by interaction.collectIsPressedAsState()
        Row(Modifier.fillMaxWidth().alpha(if (pressed) 0.65f else 1f)
            .clickable(interactionSource = interaction, indication = null, role = Role.Button,
            onClickLabel = if (external) t("在浏览器中打开", "Open in browser") else null, onClick = action)
            .heightIn(min = 62.dp).padding(horizontal = 18.dp, vertical = 13.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            Box(Modifier.size(20.dp), contentAlignment = Alignment.Center) {
                ProfileSymbol(icon, 19.dp, primary.copy(alpha = .86f))
            }
            Labels(title, description, Modifier.weight(1f))
            if (external) AsterIcon(AsterIconName.ArrowUp, 12.dp, Modifier.rotate(45f), tint = drawerPalette().tertiary)
            else ProfileDisclosure(drawerPalette().tertiary)
        }
    }
    @Composable fun Section(title: String, content: @Composable ColumnScope.() -> Unit) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(title, color = secondary, style = AsterTypography.Emphasis.copy(fontSize = 13.sp),
                modifier = Modifier.padding(horizontal = 6.dp).semantics { heading() })
            Column(Modifier.fillMaxWidth().profileCard(), content = content)
        }
    }

    Box(modifier.fillMaxSize().background(surface), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 720.dp).fillMaxWidth().verticalScroll(rememberScrollState())
            .navigationContentInset().padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
            Section(t("获取帮助", "Get Help")) {
                ActionRow(t("Aster 官网", "Aster website"),
                    t("了解 Aster 的功能和使用场景", "Explore Aster features and use cases"), external = true) {
                    openWebsite()
                }
            }
            Section(t("联系我们", "Contact Us")) {
                ActionRow(t("意见反馈", "Feedback"),
                    t("告诉我们遇到的问题，帮助 Aster 做得更好", "Tell us about issues you encounter and help improve Aster"), R.drawable.profile_conversation, action = onFeedback)
            }
        }
    }
    if (showLinkError) AsterNoticeDialog(t("帮助与反馈", "Help & Feedback"),
        t("无法打开链接，请稍后重试。", "Unable to open the link. Please try again later."),
        t("确定", "OK")) { showLinkError = false }
}
