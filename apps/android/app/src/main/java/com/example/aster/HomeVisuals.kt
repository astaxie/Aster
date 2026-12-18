package com.example.aster

import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontSynthesis
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.heading
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

// Pin the Chinese greeting to a real bold face across OEM font fallbacks.
private val homeChineseHeading = FontFamily(Font(R.font.home_heading_sc_bold, FontWeight.Bold))

/** Homepage-only metrics; Material defaults elsewhere remain unchanged. */
internal object HomeVisuals {
    val caption = AsterTypography.Caption
    val fieldLabel = AsterTypography.Badge
    val option = AsterTypography.SecondaryBody
    val headline = AsterTypography.SectionTitle
}

internal data class HomeLabelColors(val primary: Color, val secondary: Color)
@Composable internal fun homeLabelColors(): HomeLabelColors = if (isAsterInDarkTheme())
    HomeLabelColors(AsterColors.DarkPrimaryText, Color(0x99EBEBF5)) else
    HomeLabelColors(AsterColors.PrimaryText, Color(0x993C3C43))

/** A 40dp surface inside an explicit 48dp target. Do not depend on implicit
 * hit expansion through clipped/scrolling parents for these compact options. */
@Composable
internal fun HomeOptionButton(label: String, icon: AsterIconName, onClick: () -> Unit,
    iconColor: Color? = null, emphasized: Boolean = false, modelIconIdentity: ModelIconIdentity? = null,
    isCustomModel: Boolean = false, fillWidth: Boolean = false, matchRowHeight: Boolean = false,
    modifier: Modifier = Modifier) {
    val dark = isAsterInDarkTheme()
    val shape = RoundedCornerShape(12.dp)
    val foreground = homeLabelColors().primary
    val largeFont = LocalDensity.current.fontScale >= 1.5f
    Box(modifier.then(if (fillWidth) Modifier.fillMaxWidth() else Modifier)
        .then(if (matchRowHeight) Modifier.fillMaxHeight() else Modifier)
        .heightIn(min = 48.dp).homeClickable(onClick = onClick)
        .padding(vertical = if (fillWidth) 0.dp else if (emphasized) 2.dp else 4.dp),
        contentAlignment = if (fillWidth) Alignment.CenterStart else Alignment.Center) {
        ModelCornerBadge(label, isCustomModel) {
            Row(Modifier.then(if (fillWidth) Modifier.fillMaxWidth() else Modifier)
                .then(if (matchRowHeight) Modifier.fillMaxHeight() else Modifier)
                .heightIn(min = if (fillWidth) 48.dp else if (emphasized) 44.dp else 40.dp).clip(shape)
                .background(if (dark) AsterColors.DarkHomeAuxiliarySurface else AsterColors.HomeAuxiliarySurface)
                .padding(start = if (fillWidth) 14.dp else 12.dp, end = if (fillWidth) 14.dp else 12.dp,
                    top = if (fillWidth) 10.dp else if (emphasized && isCustomModel) 11.dp else if (emphasized) 8.dp else 0.dp,
                    bottom = if (fillWidth) 10.dp else if (emphasized && isCustomModel) 5.dp else if (emphasized) 8.dp else 0.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(if (emphasized) 6.dp else 8.dp)) {
                Box(Modifier.size(if (fillWidth) 18.dp else 16.dp), contentAlignment = Alignment.Center) {
                    if (modelIconIdentity != null) ModelBrandIcon(modelIconIdentity, 16.dp)
                    else AsterIcon(icon, if (emphasized) 16.dp else if (fillWidth) 15.dp else 13.dp,
                        tint = iconColor ?: foreground)
                }
                Text(label,
                    modifier = if (emphasized || fillWidth) Modifier.weight(1f, fill = false) else Modifier,
                    color = foreground,
                    maxLines = if (fillWidth && largeFont) Int.MAX_VALUE else if (fillWidth) 2 else 1,
                    overflow = TextOverflow.Ellipsis,
                    style = if (emphasized || fillWidth) AsterTypography.Emphasis else AsterTypography.SecondaryBody)
                if (emphasized) {
                    AsterIcon(AsterIconName.ChevronDown, 13.dp, tint = homeLabelColors().secondary)
                }
            }
        }
    }
}

@Composable
internal fun HomeWorkspaceLayout(modifier: Modifier = Modifier, showsRecommendations: Boolean,
    headline: String, navigationInset: androidx.compose.ui.unit.Dp = 0.dp,
    extraContentHeight: androidx.compose.ui.unit.Dp = 0.dp, isActive: Boolean = true,
    customAgent: HomeActiveAgent? = null,
    restrictionMessage: String? = null, refreshingAgent: Boolean = false,
    refreshAgent: (() -> Unit)? = null, switchAgent: (() -> Unit)? = null,
    recommendations: @Composable ColumnScope.() -> Unit) {
    val dark = isAsterInDarkTheme()
    BoxWithConstraints(modifier.fillMaxSize().padding(top = navigationInset), contentAlignment = Alignment.Center) {
        val viewport = maxHeight
        Column(Modifier.widthIn(max = 720.dp).fillMaxWidth().verticalScroll(rememberScrollState())
            .heightIn(min = viewport).padding(horizontal = 16.dp, vertical = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            customAgent?.let { agent ->
                val accent = if (dark) AsterColors.DarkCatalogAccent else AsterColors.Accent
                Box(Modifier.size(84.dp), contentAlignment = Alignment.Center) {
                    Box(
                        Modifier.fillMaxSize().background(
                            Brush.radialGradient(
                                colorStops = arrayOf(
                                    0.18f to accent.copy(alpha = 0.12f),
                                    1f to Color.Transparent,
                                )
                            ),
                            CircleShape,
                        )
                    )
                    AgentAvatarIcon(agent.icon, 56.dp, agent.isMain)
                }
                Spacer(Modifier.height(14.dp))
            }
            val chineseGreeting = customAgent == null && headline.any { it in '\u4E00'..'\u9FFF' }
            val headingFamily = when {
                chineseGreeting -> homeChineseHeading
                customAgent == null -> FontFamily.Serif
                else -> FontFamily.SansSerif
            }
            Text(customAgent?.name ?: headline, style = AsterTypography.SectionTitle.copy(
                fontFamily = headingFamily, fontWeight = if (chineseGreeting) FontWeight.Bold else FontWeight.SemiBold,
                fontSynthesis = if (chineseGreeting) FontSynthesis.None else FontSynthesis.All,
                fontSize = if (customAgent == null) 27.sp else 24.sp,
                lineHeight = if (customAgent == null) 34.sp else 30.sp, letterSpacing = (-0.3).sp),
                color = titleTextColor(),
                modifier = Modifier.semantics { heading() }, textAlign = TextAlign.Center,
                maxLines = if (customAgent == null) Int.MAX_VALUE else 2, overflow = TextOverflow.Ellipsis)
            if (customAgent != null && !customAgent.canCreate) {
                Spacer(Modifier.height(14.dp))
                val warning = if (dark) AsterColors.DarkCatalogWarning else AsterColors.CatalogWarning
                val badgeSurface = if (dark) AsterColors.DarkLiveAttentionSurface else AsterColors.LiveAttentionSurface
                val badgeBorder = if (dark) AsterColors.DarkLiveAttentionBorder else AsterColors.LiveAttentionBorder
                Row(
                    Modifier.widthIn(max = 320.dp)
                        .background(badgeSurface, RoundedCornerShape(14.dp))
                        .border(0.5.dp, badgeBorder, RoundedCornerShape(14.dp))
                        .padding(horizontal = 14.dp, vertical = 9.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    AsterIcon(AsterIconName.InfoCircle, 13.dp, tint = warning, modifier = Modifier.padding(top = 2.dp))
                    Text(L10n.source(restrictionMessage ?: "当前 Agent 暂不可创建新任务"), style = AsterTypography.Caption, color = warning)
                }
                if (refreshAgent != null || switchAgent != null) {
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (refreshAgent != null) AgentStatusAction("刷新状态", refreshAgent, refreshingAgent, refresh = true)
                        if (switchAgent != null) AgentStatusAction("切换 Agent", switchAgent)
                    }
                }
            }
            if (showsRecommendations && customAgent == null) {
                Spacer(Modifier.height(if (viewport < 460.dp) 20.dp else 28.dp))
                recommendations()
            }
        }
    }
}

@Composable
private fun AgentStatusAction(label: String, action: () -> Unit, busy: Boolean = false, refresh: Boolean = false) {
    val dark = isAsterInDarkTheme()
    Row(Modifier.heightIn(min = 32.dp)
        .background(if (dark) AsterColors.DarkElevatedSurface else AsterColors.ElevatedSurface, CircleShape)
        .border(.5.dp, if (dark) AsterColors.DarkSubtleBorder else AsterColors.SubtleBorder, CircleShape)
        .homeClickable(enabled = !busy, onClick = action).padding(horizontal = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
        if (busy) AsterActivityIndicator(Modifier.size(12.dp))
        else if (refresh) AsterIcon(AsterIconName.Refresh, 11.5.dp)
        Text(L10n.source(label), style = AsterTypography.Caption, fontWeight = FontWeight.Medium, color = titleTextColor())
    }
}
