package com.example.aster

import android.util.Log
import androidx.annotation.DrawableRes
import androidx.compose.ui.unit.Dp
import androidx.compose.foundation.border
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Presentation only; account loading, retries and navigation stay with the caller. */
internal object ProfileVisuals {
    val sectionSpacing = 16.dp
    val identity = AsterTypography.PageTitle
    val balance = AsterTypography.SecondaryBody
    val caption = AsterTypography.SecondaryBody
    val entry = AsterTypography.Emphasis
    val menu = AsterTypography.CardTitle
    val language = AsterTypography.SecondaryBody

    // UIKit segmented-control surfaces: neutral system fill and a raised selection.
    val themeTrackLight = Color(0x1F767680)
    val themeTrackDark = Color(0x3D767680)
    val themeSelectionLight = Color.White
    val themeSelectionDark = Color(0xFF636366)
}

@Composable
internal fun profileCanvas() = if (isAsterInDarkTheme()) AsterColors.DarkSurface else AsterColors.Surface

@Composable
internal fun Modifier.profileCard(radius: Int = 18): Modifier {
    val shape = RoundedCornerShape(radius.dp)
    val color = if (isAsterInDarkTheme()) AsterColors.DarkElevatedSurface else AsterColors.ElevatedSurface
    val borderColor = if (isAsterInDarkTheme()) AsterColors.DarkSubtleBorder else AsterColors.SubtleBorder
    return clip(shape).background(color).border(0.5.dp, borderColor, shape)
}

@Composable
internal fun ProfileNavigationIcon(icon: AsterIconName, label: String, modifier: Modifier = Modifier) {
    Box(modifier.size(40.dp).glassControl(navigationControl = true), contentAlignment = Alignment.Center) {
        val isBack = icon == AsterIconName.ChevronLeft
        Icon(painterResource(if (isBack) R.drawable.profile_navigation_back else icon.drawable), label,
            modifier = Modifier.size(if (isBack) 16.5.dp else 17.dp), tint = drawerPalette().primary)
    }
}

@Composable
private fun ProfileRowSymbol(icon: AsterIconName, tint: Color, language: AppLanguage) {
    val resource = when (icon) {
        AsterIconName.DocumentText -> R.drawable.profile_bill_document
        AsterIconName.Lock -> R.drawable.profile_privacy_lock
        AsterIconName.Trash -> R.drawable.profile_cache_trash
        AsterIconName.InfoCircle -> R.drawable.profile_about_circle
        AsterIconName.FeedbackCircle -> R.drawable.profile_help_circle
        AsterIconName.Photo -> R.drawable.profile_photo
        AsterIconName.TextSize -> if (language == AppLanguage.SIMPLIFIED_CHINESE)
            R.drawable.profile_font_zh else R.drawable.profile_font_latin
        else -> icon.drawable
    }
    Box(Modifier.size(20.dp), contentAlignment = Alignment.Center) {
        // The two localized letters span a wider baseline than the other symbols.
        if (icon == AsterIconName.Logout) AsterIcon(icon, 19.dp, tint = tint)
        else Icon(painterResource(resource), null,
            modifier = Modifier.requiredSize(if (icon == AsterIconName.TextSize) 23.dp else 19.dp), tint = tint)
    }
}

@Composable
internal fun ProfileSymbol(@DrawableRes resource: Int, size: Dp, tint: Color, modifier: Modifier = Modifier) {
    Icon(painterResource(resource), null, modifier.size(size), tint = tint)
}

@Composable
internal fun ProfileDisclosure(tint: Color, size: Dp = 12.dp) {
    ProfileSymbol(R.drawable.profile_disclosure, size, tint)
}

@Composable
internal fun ProfileOverview(modifier: Modifier = Modifier, name: String, language: String,
    balanceLabel: String, planName: String, languageLabel: String, privacyLabel: String,
    logoutLabel: String, onLanguage: () -> Unit,
    onPrivacy: () -> Unit, onAbout: () -> Unit, onVersion: () -> Unit, onLogout: () -> Unit,
    appearance: AppAppearanceStore? = null, languageCode: AppLanguage = AppLanguage.ENGLISH,
    onFeedback: (() -> Unit)? = null, onFontSize: () -> Unit = {}, onAccountClosure: (() -> Unit)? = null, onUsage: (() -> Unit)? = null,
    onPurchase: (() -> Unit)? = null, onBilling: (() -> Unit)? = null, isFreeUser: Boolean = false,
    beforeClearCache: (() -> Unit)? = null, onBuyCredits: (() -> Unit)? = null,
    onPricing: (() -> Unit)? = null, plan: ProfilePlan? = null,
    balance: @Composable () -> Unit) {
    val colors = drawerPalette()
    val secondaryText = if (isAsterInDarkTheme()) AsterColors.DarkSecondaryText else AsterColors.SecondaryText
    val fontScale = LocalDensity.current.fontScale
    val dark = isAsterInDarkTheme()
    LaunchedEffect(dark, fontScale) {
        Log.d("AsterRenderer", "Profile appearance updated dark=$dark font_scale=$fontScale")
    }
    Column(modifier.fillMaxSize().background(profileCanvas()), horizontalAlignment = Alignment.CenterHorizontally) {
        Column(Modifier.weight(1f).widthIn(max = 720.dp).fillMaxWidth().verticalScroll(rememberScrollState()).navigationContentInset()
            .padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 28.dp)) {
            Column(Modifier.fillMaxWidth().profileCard()) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(name, modifier = Modifier.weight(1f, fill = false), maxLines = 1,
                                overflow = TextOverflow.Ellipsis, color = titleTextColor(), style = AsterTypography.CardTitle)
                            Text(planName, color = if (isFreeUser) secondaryText else purchaseBadgeText(), maxLines = 1,
                                style = AsterTypography.Caption.copy(fontSize = 11.5.sp, fontWeight = FontWeight.Medium),
                                modifier = Modifier.background(if (isFreeUser) profileCanvas() else purchaseBadgeText().copy(alpha = .12f),
                                    RoundedCornerShape(50)).padding(horizontal = 7.dp, vertical = 3.dp))
                        }
                        if (isFreeUser && onPurchase != null) Text(storageText("升级解锁更多积分与权益", "Upgrade for more credits and benefits", languageCode),
                            color = colors.secondary, style = AsterTypography.Caption)
                    }
                    (onBuyCredits ?: onPurchase)?.let { purchase ->
                        Box(Modifier.heightIn(min = 44.dp).clickable(role = Role.Button, onClick = purchase), contentAlignment = Alignment.Center) {
                            val label = when {
                                onBuyCredits != null && plan?.canUpgrade == true -> usageText("upgrade_action", languageCode)
                                onBuyCredits != null -> usageText("purchase_credits", languageCode)
                                isFreeUser -> storageText("升级", "Upgrade", languageCode)
                                else -> storageText("查看套餐", "View plans", languageCode)
                            }
                            Text(label,
                                style = AsterTypography.Emphasis, color = if (isFreeUser) primaryActionText() else colors.primary,
                                modifier = Modifier.background(if (isFreeUser) colors.primary else colors.accountSurface,
                                    RoundedCornerShape(50)).padding(horizontal = 14.dp, vertical = 8.dp))
                        }
                    }
                }
                plan?.upgradeMessage(languageCode, onBuyCredits != null)?.let { message ->
                    Text(message, Modifier.padding(start = 18.dp, end = 18.dp, bottom = 14.dp),
                        color = secondaryText, style = AsterTypography.Caption)
                }
                HorizontalDivider(Modifier.padding(horizontal = 18.dp), thickness = 0.5.dp, color = colors.separator)
                Row(Modifier.fillMaxWidth().heightIn(min = 54.dp)
                    .then(if (onUsage != null) Modifier.clickable(role = Role.Button, onClick = onUsage) else Modifier)
                    .padding(horizontal = 18.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    ProfileRowSymbol(AsterIconName.Sparkles, colors.primary.copy(alpha = .86f), languageCode)
                    Text(balanceLabel, color = colors.primary, modifier = Modifier.weight(1f), style = AsterTypography.Body.copy(fontSize = 15.sp))
                    balance()
                    if (onUsage != null) ProfileDisclosure(colors.tertiary)
                }
            }
            Spacer(Modifier.height(ProfileVisuals.sectionSpacing))
            Column(Modifier.profileCard()) {
                ProfileMenuRow(languageLabel, AsterIconName.ProfileLanguageGlobe, language, onLanguage)
                if (appearance != null) {
                    HorizontalDivider(Modifier.padding(start = 52.dp, end = 18.dp), thickness = 0.5.dp, color = colors.separator)
                    ProfileThemeRow(appearance, languageCode)
                    HorizontalDivider(Modifier.padding(start = 52.dp, end = 18.dp), thickness = 0.5.dp, color = colors.separator)
                    ProfileMenuRow(L10n.text("profile.font_size.title", languageCode), AsterIconName.TextSize,
                        symbolLanguage = languageCode, value = when {
                            appearance.followsSystemFont -> L10n.text("appearance.theme.system", languageCode)
                            appearance.fontStep == 1 -> L10n.text("appearance.font.standard", languageCode)
                            else -> "${appearance.fontStep + 1} / 5"
                        }, onClick = onFontSize)
                }
                beforeClearCache?.let {
                    HorizontalDivider(Modifier.padding(start = 52.dp, end = 18.dp), thickness = 0.5.dp, color = colors.separator)
                    ProfileClearCacheRow(languageCode, it)
                }
            }
            Spacer(Modifier.height(ProfileVisuals.sectionSpacing))
            Column(Modifier.profileCard()) {
                if (onPricing != null) {
                    ProfileMenuRow(pricingText("title", languageCode), AsterIconName.Cpu, onClick = onPricing, iconTint = colors.primary)
                    HorizontalDivider(Modifier.padding(start = 52.dp, end = 18.dp), thickness = 0.5.dp, color = colors.separator)
                }
                if (onBilling != null) {
                    ProfileMenuRow(billingText("title", languageCode), AsterIconName.DocumentText,
                        onClick = onBilling, iconTint = colors.primary)
                    HorizontalDivider(Modifier.padding(start = 52.dp, end = 18.dp), thickness = 0.5.dp, color = colors.separator)
                }
                ProfileMenuRow(privacyLabel, AsterIconName.Lock, onClick = onPrivacy)
                if (onFeedback != null) {
                    HorizontalDivider(Modifier.padding(start = 52.dp, end = 18.dp), thickness = 0.5.dp, color = colors.separator)
                    ProfileMenuRow(feedbackText("帮助与反馈", "Help & Feedback", languageCode), AsterIconName.FeedbackCircle, onClick = onFeedback)
                }
            }
            Spacer(Modifier.height(ProfileVisuals.sectionSpacing))
            Column(Modifier.profileCard()) {
                ProfileMenuRow(L10n.text("profile.about.title", languageCode), AsterIconName.InfoCircle, onClick = onAbout)
                HorizontalDivider(Modifier.padding(start = 52.dp, end = 18.dp), thickness = 0.5.dp, color = colors.separator)
                ProfileMenuRow(L10n.text("profile.version.format", languageCode).format(BuildConfig.VERSION_NAME),
                    AsterIconName.ArrowUpCircle, onClick = onVersion)
            }
            Spacer(Modifier.height(ProfileVisuals.sectionSpacing))
            Column(Modifier.fillMaxWidth().profileCard()) {
                ProfileMenuRow(logoutLabel, AsterIconName.Logout, onClick = onLogout, showChevron = false)
            }
            if (onAccountClosure != null) {
                Box(Modifier.align(Alignment.CenterHorizontally).padding(top = 8.dp)
                    .clickable(role = Role.Button, onClick = onAccountClosure)
                    .heightIn(min = 48.dp).padding(horizontal = 16.dp),
                    contentAlignment = Alignment.Center) {
                    Text(closureText("closure.entry", languageCode),
                        color = colors.tertiary,
                        textAlign = TextAlign.Center,
                        style = AsterTypography.Caption)
                }
            }
        }
    }
}

@Composable
internal fun ProfileMenuRow(label: String, icon: AsterIconName, value: String? = null,
    onClick: (() -> Unit)? = null, showChevron: Boolean = true, iconTint: Color? = null,
    trailingIcon: AsterIconName = AsterIconName.ChevronRight,
    symbolLanguage: AppLanguage = AppLanguage.ENGLISH) {
    val colors = drawerPalette()
    val compact = androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp < 400 &&
        LocalDensity.current.fontScale <= 1f
    Row(Modifier.fillMaxWidth().heightIn(min = if (compact) 48.dp else 54.dp)
        .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
        .padding(horizontal = 18.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        ProfileRowSymbol(icon, (iconTint ?: colors.primary).copy(alpha = .86f), symbolLanguage)
        Text(label,
            color = colors.primary,
            modifier = Modifier.weight(1f),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            style = AsterTypography.Body.copy(fontSize = 15.sp))
        value?.let {
            Text(it,
                color = if (isAsterInDarkTheme()) AsterColors.DarkSecondaryText else AsterColors.SecondaryText,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.widthIn(max = 140.dp),
                style = AsterTypography.SecondaryBody.copy(fontSize = 14.5.sp))
        }
        if (showChevron && onClick != null) {
            val tint = if (isAsterInDarkTheme()) AsterColors.DarkTertiaryText else AsterColors.TertiaryText
            if (trailingIcon == AsterIconName.ChevronRight) ProfileDisclosure(tint)
            else AsterIcon(trailingIcon, 11.dp, tint = tint)
        }
    }
}

@Composable
internal fun ProfileLanguageOptions(modifier: Modifier, options: List<String>, selectedIndex: Int,
    selectedDescription: String, onSelect: (Int) -> Unit) {
    val colors = drawerPalette()
    Box(modifier.background(profileCanvas()), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 720.dp).fillMaxWidth().verticalScroll(rememberScrollState()).navigationContentInset()
            .padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 28.dp)) {
            Column(Modifier.profileCard().selectableGroup()) {
                options.forEachIndexed { index, label ->
                    Row(Modifier.fillMaxWidth().heightIn(min = 54.dp).selectable(selectedIndex == index, role = Role.RadioButton) { onSelect(index) }
                        .semantics { if (selectedIndex == index) stateDescription = selectedDescription }
                        .padding(horizontal = 18.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(label, color = colors.primary, modifier = Modifier.weight(1f), style = AsterTypography.Body.copy(fontSize = 15.sp))
                        if (selectedIndex == index) AsterIcon(AsterIconName.Check, 16.dp,
                            tint = colors.primary)
                    }
                    if (index < options.lastIndex) HorizontalDivider(Modifier.padding(start = 18.dp, end = 18.dp),
                        thickness = 0.5.dp, color = colors.separator)
                }
            }
        }
    }
}

@Composable
internal fun ProfilePermissionOptions(modifier: Modifier, explanation: String, labels: List<String>,
    settingsLabel: String, descriptions: List<String> = emptyList(),
    statuses: List<String> = emptyList(),
    footer: @Composable () -> Unit = {}, onSettings: () -> Unit) {
    val colors = drawerPalette()
    Box(modifier.background(profileCanvas()), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 720.dp).fillMaxWidth().verticalScroll(rememberScrollState()).navigationContentInset()
            .padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 28.dp)) {
            Text(if (L10n.languageTag.startsWith("en")) "System Permissions" else "系统权限", Modifier.padding(start = 6.dp).semantics { heading() }, color = colors.secondary,
                style = AsterTypography.Emphasis.copy(fontSize = 13.sp))
            Spacer(Modifier.height(8.dp))
            Column(Modifier.fillMaxWidth().profileCard()) {
                val icons = listOf(AsterIconName.Photo, AsterIconName.Camera, AsterIconName.Microphone)
                labels.forEachIndexed { index, label ->
                    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable(role = Role.Button, onClick = onSettings)
                        .padding(horizontal = 18.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        icons.getOrNull(index)?.let { ProfileRowSymbol(it, colors.primary.copy(alpha = .86f), AppLanguage.ENGLISH) }
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text(label, color = colors.primary, style = AsterTypography.CardTitle)
                            descriptions.getOrNull(index)?.let { description ->
                                Text(description, color = colors.secondary, style = AsterTypography.Caption)
                            }
                        }
                        Text(statuses.getOrNull(index) ?: settingsLabel, color = colors.secondary, style = AsterTypography.SecondaryBody)
                        ProfileDisclosure(colors.tertiary)
                    }
                    if (index < labels.lastIndex) HorizontalDivider(Modifier.padding(start = 52.dp),
                        thickness = 0.5.dp, color = colors.separator)
                }
            }
            Text(explanation, Modifier.padding(start = 6.dp, end = 6.dp, top = 10.dp),
                color = colors.tertiary, style = AsterTypography.Caption)
            footer()
        }
    }
}

@Composable
internal fun ProfileUsageAnalyticsOption(enabled: Boolean, title: String, description: String,
    onCheckedChange: (Boolean) -> Unit) {
    val colors = drawerPalette()
    Spacer(Modifier.height(ProfileVisuals.sectionSpacing))
    Text(if (L10n.languageTag.startsWith("en")) "Data & Privacy" else "数据与隐私", Modifier.padding(start = 6.dp).semantics { heading() }, color = colors.secondary,
        style = AsterTypography.Emphasis.copy(fontSize = 13.sp))
    Spacer(Modifier.height(8.dp))
    Column(Modifier.fillMaxWidth().profileCard().padding(horizontal = 18.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(title, color = colors.primary, style = AsterTypography.CardTitle, modifier = Modifier.weight(1f))
            AsterSwitch(enabled, contentDescription = title, onCheckedChange = onCheckedChange)
        }
        Text(description, color = colors.secondary, style = AsterTypography.SecondaryBody)
    }
}

@Composable
internal fun ProfilePickerMenuRow(label: String, selected: Boolean, onClick: () -> Unit) {
    val ink = drawerPalette().primary
    Row(Modifier.fillMaxWidth().selectable(selected, role = Role.RadioButton, onClick = onClick)
        .heightIn(min = 46.dp).padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Box(Modifier.size(20.dp), contentAlignment = Alignment.Center) {
            if (selected) AsterIcon(AsterIconName.Check, 15.dp, tint = ink)
        }
        Text(label, color = ink, style = AsterTypography.Body)
    }
}

@Composable
private fun ProfileThemeRow(appearance: AppAppearanceStore, language: AppLanguage) {
    val hapticView = androidx.compose.ui.platform.LocalView.current
    var expanded by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.CenterEnd) {
        ProfileMenuRow(L10n.text("profile.theme.title", language), AsterIconName.Moon, trailingIcon = AsterIconName.ChevronsUpDown,
            value = L10n.text(appearance.theme.titleKey, language), onClick = { expanded = true })
        Box(Modifier.matchParentSize().padding(end = 4.dp).wrapContentWidth(Alignment.End).width(216.dp)) {
            val colors = drawerPalette()
            AsterActionMenu(expanded, { expanded = false }, Modifier.width(216.dp), offset = DpOffset(0.dp, 8.dp)) {
                AppThemePreference.entries.forEachIndexed { index, theme ->
                    if (index > 0) Spacer(Modifier.height(2.dp))
                    Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp).clip(RoundedCornerShape(14.dp))
                        .selectable(appearance.theme == theme, role = Role.RadioButton) {
                            expanded = false
                            if (appearance.theme != theme) {
                                AsterHaptics.play(hapticView, AsterHaptics.Event.SelectionChanged)
                                appearance.selectTheme(theme)
                            }
                        }.heightIn(min = 46.dp).padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(20.dp), contentAlignment = Alignment.Center) {
                            if (appearance.theme == theme) AsterIcon(AsterIconName.Check, 14.dp, tint = colors.primary)
                        }
                        Spacer(Modifier.width(8.dp))
                        Box(Modifier.size(24.dp), contentAlignment = Alignment.Center) {
                            val icon = when (theme) {
                                AppThemePreference.SYSTEM -> AsterIconName.Appearance
                                AppThemePreference.LIGHT -> AsterIconName.Sun
                                AppThemePreference.DARK -> AsterIconName.Moon
                            }
                            AsterIcon(icon, if (theme == AppThemePreference.LIGHT) 18.dp else 17.dp, tint = colors.primary)
                        }
                        Spacer(Modifier.width(12.dp))
                        Text(L10n.text(theme.titleKey, language), color = colors.primary, style = AsterTypography.Body)
                    }
                }
            }
        }
    }
}

@Composable
internal fun <T> AsterSegmentedControl(
    options: List<T>,
    selected: T?,
    label: (T) -> String,
    modifier: Modifier = Modifier,
    onSelect: (T) -> Unit,
) {
    val dark = isAsterInDarkTheme()
    val track = if (dark) ProfileVisuals.themeTrackDark else ProfileVisuals.themeTrackLight
    val selection = if (dark) ProfileVisuals.themeSelectionDark else ProfileVisuals.themeSelectionLight
    val pill = RoundedCornerShape(50)
    Box(modifier.selectableGroup(), contentAlignment = Alignment.Center) {
        // Keep the capsule compact inside Android's full-height touch targets.
        Box(Modifier.matchParentSize().padding(vertical = 8.dp).background(track, pill))
        Row(Modifier.fillMaxWidth().padding(horizontal = 2.dp)) {
            options.forEach { option ->
                val isSelected = selected == option
                Box(Modifier.weight(1f).heightIn(min = 48.dp)
                    .selectable(
                        selected = isSelected,
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        role = Role.RadioButton,
                        onClick = { onSelect(option) },
                    )
                    .padding(vertical = 10.dp), contentAlignment = Alignment.Center) {
                    if (isSelected) {
                        Box(Modifier.matchParentSize().shadow(2.dp, pill).background(selection, pill))
                    }
                    Text(label(option),
                        color = androidx.compose.material3.MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        modifier = Modifier.padding(vertical = 6.dp),
                        style = AsterTypography.Emphasis)
                }
            }
        }
    }
}
