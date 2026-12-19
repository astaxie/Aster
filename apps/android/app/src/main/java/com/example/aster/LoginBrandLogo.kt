package com.example.aster

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp

@Composable
internal fun Modifier.loginBackground(welcome: Boolean): Modifier {
    val dark = isAsterInDarkTheme()
    val canvas = if (dark) Color(0xFF0B0C10) else Color.White
    val intensity = if (welcome) 1f else .45f
    return background(canvas).drawWithCache {
        val stops = if (dark) listOf(Color(0x85212A47), Color(0x3D19172E), Color(0x0F0E0F14), canvas.copy(alpha = 0f))
            else listOf(Color(0xFFF0F4FF), Color(0xEBF6F8FF), Color(0x8CFBFCFF), Color.White.copy(alpha = 0f))
        val base = Brush.verticalGradient(0f to stops[0], .34f to stops[1], .64f to stops[2], 1f to stops[3],
            endY = maxOf(360.dp.toPx(), size.height * .68f))
        val orb = maxOf(size.width, 360.dp.toPx()) * .92f
        fun glow(x: Float, y: Float, color: Color) = Brush.radialGradient(
            listOf(color, color.copy(alpha = 0f)), Offset(x, y), orb * .5f)
        val left = glow(.12f * orb, .38f * orb, if (dark) Color(0x243573FF) else Color(0x337FC7FF))
        val right = glow(size.width - .12f * orb, .44f * orb, if (dark) Color(0x1A917CFF) else Color(0x4DD7CCFF))
        onDrawBehind {
            drawRect(base, alpha = intensity)
            drawRect(left, alpha = intensity)
            drawRect(right, alpha = intensity)
        }
    }
}

@Composable
internal fun LoginBrandLogo(modifier: Modifier, halo: Boolean = false) {
    val dark = isAsterInDarkTheme()
    val shadow = if (dark) Color(0xFF87AEFF) else Color(0xFF5157D8)
    val shape = RoundedCornerShape(28)
    Image(painterResource(R.drawable.launch_logo), null, modifier.drawBehind {
        if (halo) {
            val radius = size.width * 1.075f
            drawCircle(Brush.radialGradient(listOf(shadow.copy(alpha = if (dark) .22f else .18f),
                shadow.copy(alpha = 0f)), center, radius), radius, center)
        }
    }.shadow(if (halo) 12.dp else 5.dp, shape, clip = false, ambientColor = shadow, spotColor = shadow).clip(shape))
}
