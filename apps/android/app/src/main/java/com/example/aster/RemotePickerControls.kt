package com.example.aster

import android.util.Log
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.runtime.getValue
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.background
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text

/** Shared presentation only; callers retain selection, validation and commit behavior. */
@Composable
internal fun RemotePickerDoneButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    title: String = L10n.source("完成"),
    showPressFeedback: Boolean = true,
) {
    val dark = isAsterInDarkTheme()
    val surface = if (dark) AsterColors.DarkElevatedSurface else AsterColors.ElevatedSurface
    val border = if (dark) AsterColors.DarkSubtleBorder else AsterColors.SubtleBorder
    Box(
        modifier.widthIn(min = 64.dp).heightIn(min = 48.dp)
            .clickable(enabled = enabled, role = Role.Button,
                interactionSource = remember { MutableInteractionSource() },
                indication = if (showPressFeedback) LocalIndication.current else null) {
                Log.d("AsterRenderer", "Picker commit requested")
                onClick()
            },
        contentAlignment = Alignment.Center,
    ) {
        Text(title,
            modifier = Modifier.background(surface.copy(alpha = 0.7f), CircleShape)
                .border(1.dp, border, CircleShape).padding(horizontal = 14.dp, vertical = 7.dp),
            color = MaterialTheme.colorScheme.onSurface.copy(alpha = if (enabled) 1f else 0.45f),
            style = AsterTypography.ButtonLabel)
    }
}

/** Keep row text aligned when selection changes. */
@Composable
internal fun RemotePickerSelectionIndicator(selected: Boolean) {
    val dark = isAsterInDarkTheme()
    val accent = if (dark) AsterColors.DarkCatalogAccent else AsterColors.CatalogAccent
    val onAccent = if (dark) AsterColors.DarkPickerOnAccent else AsterColors.PickerOnAccent
    Box(Modifier.size(24.dp), contentAlignment = Alignment.Center) {
        if (selected) {
            Box(Modifier.size(20.dp).background(accent, CircleShape), contentAlignment = Alignment.Center) {
                AsterIcon(AsterIconName.Check, 12.dp, tint = onAccent, contentDescription = "已选择")
            }
        }
    }
}

/** Shared switch with an Android-sized hit target and switch accessibility semantics. */
@Composable
internal fun AsterSwitch(
    checked: Boolean,
    contentDescription: String,
    onCheckedChange: (Boolean) -> Unit,
) {
    Box(
        Modifier.heightIn(min = 48.dp).widthIn(min = 48.dp)
            .toggleable(value = checked, role = Role.Switch, onValueChange = onCheckedChange)
            .semantics { this.contentDescription = contentDescription },
        contentAlignment = Alignment.CenterEnd,
    ) {
        AsterSwitchTrack(checked)
    }
}

@Composable
internal fun AsterSwitchTrack(checked: Boolean, compact: Boolean = false, enabled: Boolean = true) {
    val dark = isAsterInDarkTheme()
    val scale = if (compact) 0.9f else 1f
    val trackWidth = 56.dp * scale
    val thumbWidth = 30.dp * scale
    val inset = 2.dp * scale
    val position by animateFloatAsState(if (checked) 1f else 0f, tween(150), label = "switchThumb")
    val trackColor by animateColorAsState(
        targetValue = when {
            checked && dark -> AsterColors.DarkSwitchOn
            checked -> AsterColors.SwitchOn
            else -> MaterialTheme.colorScheme.onSurface.copy(alpha = 0.28f)
        },
        animationSpec = tween(150),
        label = "switchTrack",
    )
    Box(
        Modifier.size(trackWidth, 28.dp * scale)
            .alpha(if (enabled) 1f else 0.45f)
            .background(trackColor, CircleShape)
            .padding(inset),
        contentAlignment = Alignment.CenterStart,
    ) {
        Box(Modifier.offset(x = (trackWidth - thumbWidth - inset * 2) * position)
            .size(thumbWidth, 24.dp * scale).background(Color.White, CircleShape))
    }
}

internal enum class RemotePickerTagKind { Image, Thinking, Tools, DefaultAgent }

/** Shared semantic tags for model capabilities and Agent defaults. */
@Composable
internal fun RemotePickerTag(title: String, kind: RemotePickerTagKind) {
    val dark = isAsterInDarkTheme()
    val background = when (kind) {
        RemotePickerTagKind.Image -> if (dark) AsterColors.DarkPickerImageTagSurface else AsterColors.PickerImageTagSurface
        RemotePickerTagKind.Thinking, RemotePickerTagKind.Tools -> if (dark) AsterColors.DarkPickerToolsTagSurface else AsterColors.PickerToolsTagSurface
        RemotePickerTagKind.DefaultAgent -> if (dark) AsterColors.DarkPickerDefaultAgentTagSurface else AsterColors.PickerDefaultAgentTagSurface
    }
    val foreground = when (kind) {
        RemotePickerTagKind.Image -> if (dark) AsterColors.DarkPickerImageTagText else AsterColors.PickerImageTagText
        RemotePickerTagKind.Thinking, RemotePickerTagKind.Tools -> if (dark) AsterColors.DarkPickerToolsTagText else AsterColors.PickerToolsTagText
        RemotePickerTagKind.DefaultAgent -> if (dark) AsterColors.DarkPickerDefaultAgentTagText else AsterColors.PickerDefaultAgentTagText
    }
    Text(L10n.source(title),
        modifier = Modifier.background(background, RoundedCornerShape(5.dp))
            .padding(horizontal = 6.dp, vertical = 3.dp),
        color = foreground,
        style = AsterTypography.Badge)
}
