package com.example.aster

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer

internal val RemoteActivityLayout.Kind.icon: AsterIconName? get() = when (this) {
    RemoteActivityLayout.Kind.Command -> AsterIconName.ActivityCommand
    RemoteActivityLayout.Kind.Read -> AsterIconName.ActivityRead
    RemoteActivityLayout.Kind.Edit -> AsterIconName.ActivityEdit
    RemoteActivityLayout.Kind.Search -> AsterIconName.ActivitySearch
    RemoteActivityLayout.Kind.Web -> AsterIconName.ActivityWeb
    RemoteActivityLayout.Kind.Media -> AsterIconName.ActivityMedia
    RemoteActivityLayout.Kind.Agent -> AsterIconName.ActivityAgent
    RemoteActivityLayout.Kind.Todo -> AsterIconName.ActivityTodo
    RemoteActivityLayout.Kind.Schedule -> AsterIconName.ActivitySchedule
    RemoteActivityLayout.Kind.Tool -> AsterIconName.ActivityTool
    RemoteActivityLayout.Kind.Thinking -> AsterIconName.ActivityThinking
}

@Composable
internal fun Modifier.liveStepHighlight(active: Boolean): Modifier {
    if (!active) return this
    val highlight = MaterialTheme.colorScheme.onSurface
    val transition = rememberInfiniteTransition(label = "active step")
    val phase by transition.animateFloat(-.35f, 1.35f,
        infiniteRepeatable(tween(2400, easing = LinearEasing)), label = "text highlight")
    return graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }.drawWithContent {
        drawContent()
        if (size.width > 0f) {
            val center = phase * size.width
            val radius = .18f * size.width
            drawRect(Brush.horizontalGradient(listOf(Color.Transparent, highlight, Color.Transparent),
                startX = center - radius, endX = center + radius), blendMode = BlendMode.SrcAtop)
        }
    }
}
