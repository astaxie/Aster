package com.example.aster

import android.view.HapticFeedbackConstants
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.exp

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun LoginMethodPage(agreed: Boolean, available: Boolean, policyConfigured: Boolean,
    configurationError: String?, onConsent: () -> Unit, onPrivacy: () -> Unit, onTerms: () -> Unit,
    onContinue: () -> Unit, onClose: () -> Unit,
    consentPrompt: MutableState<Boolean> = rememberSaveable { mutableStateOf(false) },
    language: AppLanguage = AppLanguage.SIMPLIFIED_CHINESE, allowsDismissal: Boolean = true,
    employeeLogo: Int? = null, waiting: Boolean = false, onEmployee: () -> Unit = {},
    onCancelEmployee: () -> Unit = {}, phoneLoginAvailable: Boolean = true,
    employeeConsentTarget: MutableState<Boolean> = rememberSaveable { mutableStateOf(false) }) {
    fun t(value: String) = L10n.source(value, language)
    var showConsent by consentPrompt
    var methodsOpen by rememberSaveable { mutableStateOf(false) }
    fun select(employee: Boolean) {
        employeeConsentTarget.value = employee
        if (!agreed || !policyConfigured) showConsent = true
        else if (employee) onEmployee() else onContinue()
    }
    BoxWithConstraints(Modifier.fillMaxSize().loginBackground(welcome = true).safeDrawingPadding()) {
        val pageHeight = maxHeight
        val fontScale = LocalDensity.current.fontScale
        val largeText = fontScale >= 1.6f
        val compact = pageHeight < 680.dp || maxWidth < 360.dp || largeText
        val split = maxWidth >= 760.dp && maxWidth > pageHeight && !largeText
        Layout(
            modifier = Modifier.fillMaxSize().padding(top = if (allowsDismissal) 56.dp else 0.dp,
                bottom = if (compact) 14.dp else 24.dp),
            content = {
                LoginWelcome(language, compact, split, showArtwork = !largeText && maxWidth >= 320.dp)
                Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),
                    horizontalAlignment = Alignment.CenterHorizontally) {
                    if (split) LoginWelcomeHeader(language, compact)
                    Button(
                        onClick = { if (!phoneLoginAvailable && waiting) onCancelEmployee() else select(!phoneLoginAvailable) },
                        enabled = available,
                        shape = CircleShape,
                        modifier = Modifier.padding(horizontal = 24.dp).widthIn(max = 360.dp)
                            .fillMaxWidth().heightIn(min = 54.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = LoginInk, contentColor = loginCanvas),
                    ) {
                        val label = if (phoneLoginAvailable) t("手机号登录")
                            else L10n.text(if (waiting) "login.employee.cancel" else "login.method.aster", language)
                        Text(label, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                    }
                    if (employeeLogo != null && phoneLoginAvailable) {
                        Spacer(Modifier.height(6.dp))
                        TextButton(onClick = { methodsOpen = true }, enabled = available,
                            modifier = Modifier.padding(horizontal = 24.dp).widthIn(max = 360.dp)
                                .fillMaxWidth().heightIn(min = 48.dp)) {
                            Text(L10n.text("login.method.other", language), fontSize = 13.sp, color = LoginSecondary)
                        }
                    }
                    configurationError?.let {
                        Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(24.dp),
                            style = AsterTypography.SecondaryBody)
                    }
                    Spacer(Modifier.height(if (employeeLogo == null) 14.dp else 4.dp))
                    Row(
                        Modifier.padding(horizontal = 16.dp).widthIn(max = 392.dp).padding(end = 20.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Box(
                            Modifier.size(44.dp).toggleable(value = agreed, role = Role.Checkbox,
                                interactionSource = null, indication = null, onValueChange = { onConsent() })
                                .semantics { contentDescription = if (agreed) t("已同意协议") else t("同意协议") },
                            contentAlignment = Alignment.CenterEnd,
                        ) {
                            if (agreed) AsterIcon(AsterIconName.CheckCircleFilled, 18.dp, tint = LoginInk)
                            else Box(Modifier.size(17.dp).border(1.25.dp,
                                if (isAsterInDarkTheme()) Color(0xFF687085) else Color(0xFF8A8F9E), CircleShape))
                        }
                        val linkStyle = TextLinkStyles(SpanStyle(color = LoginInk, textDecoration = TextDecoration.Underline))
                        val text = buildAnnotatedString {
                            append(if (policyConfigured) t("我已阅读并同意") else t("协议暂不可用，请稍后重试"))
                            if (policyConfigured) {
                                withLink(LinkAnnotation.Clickable("privacy", linkStyle) { onPrivacy() }) { append(t("个人信息处理规则")) }
                                append(if (language == AppLanguage.ENGLISH) " and " else "和")
                                withLink(LinkAnnotation.Clickable("terms", linkStyle) { onTerms() }) { append(t("服务协议")) }
                            }
                        }
                        BoxWithConstraints {
                            val density = LocalDensity.current
                            val measurer = rememberTextMeasurer()
                            val baseStyle = AsterTypography.Caption.copy(
                                color = LoginSecondary, fontSize = 13.sp,
                            )
                            val style = if (language == AppLanguage.SIMPLIFIED_CHINESE && fontScale <= 1.15f) {
                                val available = with(density) { maxWidth.roundToPx() }
                                val measured = measurer.measure(text, baseStyle, softWrap = false).size.width
                                if (available > 0 && measured > available) {
                                    baseStyle.copy(fontSize = (baseStyle.fontSize.value * (available - 1) / measured)
                                        .coerceAtLeast(11.5f).sp)
                                } else baseStyle
                            } else baseStyle
                            Text(text, style = style, modifier = Modifier.clickable(
                                interactionSource = null, indication = null, onClick = onConsent,
                            ))
                        }
                    }
                }
            },
        ) { measurables, constraints ->
            val width = constraints.maxWidth
            val height = constraints.maxHeight
            val regionWidth = if (split) width / 2 else width
            val bounds = constraints.copy(minWidth = regionWidth, maxWidth = regionWidth, minHeight = 0)
            val gap = (if (compact) 16.dp else 24.dp).roundToPx()
            // Keep sign-in reachable as text grows. On short screens each section can scroll independently.
            val dock = measurables[1].measure(bounds.copy(maxHeight = if (split) height else height / 2))
            val welcomeHeight = if (split) height else (height - dock.height - gap).coerceAtLeast(0)
            val welcome = measurables[0].measure(bounds.copy(maxHeight = welcomeHeight))
            layout(width, height) {
                val dockY = if (split) (height - dock.height) / 2 else height - dock.height
                welcome.placeRelative(0, (welcomeHeight - welcome.height) / 2)
                dock.placeRelative(if (split) regionWidth else 0, dockY)
            }
        }
        if (allowsDismissal) LoginCloseButton(t("关闭"), onClose, modifier = Modifier.align(Alignment.TopEnd)
            .padding(top = 8.dp, end = 16.dp))
    }
    if (methodsOpen && employeeLogo != null) {
        val dark = isAsterInDarkTheme()
        val panel = if (dark) Color(0xFF161923) else Color.White
        AsterBottomSheet(onDismissRequest = { methodsOpen = false }, containerColor = panel,
            modifier = Modifier.widthIn(max = 520.dp),
            dragHandle = null, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp), scrimColor = Color.Black.copy(alpha = .36f)) {
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState())
                .padding(start = 20.dp, top = 24.dp, end = 20.dp, bottom = 32.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(L10n.text("login.method.other", language), Modifier.weight(1f).semantics { heading() }, color = LoginInk,
                        fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
                    TextButton(onClick = { methodsOpen = false }) { Text(t("取消"), fontSize = 15.sp, color = LoginSecondary) }
                }
                Spacer(Modifier.height(12.dp))
                val shape = RoundedCornerShape(18.dp)
                Row(Modifier.fillMaxWidth().clip(shape)
                    .background(if (dark) Color(0xFF1C202E) else Color(0xFFF6F7FA))
                    .clickable(role = Role.Button) {
                        methodsOpen = false
                        if (waiting) onCancelEmployee() else select(true)
                    }.heightIn(min = 56.dp).padding(horizontal = 14.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    if (!waiting) Box(Modifier.size(40.dp).background(panel, RoundedCornerShape(12.dp)),
                        contentAlignment = Alignment.Center) {
                        Image(painterResource(employeeLogo),
                            contentDescription = null, modifier = Modifier.size(22.dp))
                    }
                    Text(L10n.text(if (waiting) "login.employee.cancel" else "login.method.employee", language),
                        Modifier.weight(1f), color = LoginInk, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                    AsterIcon(AsterIconName.ChevronRight, 16.dp, tint = LoginSecondary)
                }
            }
        }
    }
    if (showConsent) {
        if (policyConfigured) LoginConsentDialog(
            available = available,
            language = language,
            onPrivacy = onPrivacy,
            onTerms = onTerms,
            onDismiss = { showConsent = false },
            onConfirm = {
                // Read live prompt state to ignore repeated taps before recomposition.
                if (showConsent && available) {
                    showConsent = false
                    if (!agreed) onConsent()
                    if (employeeConsentTarget.value && employeeLogo != null) onEmployee() else onContinue()
                }
            },
        ) else AsterAlertDialog(onDismissRequest = { showConsent = false },
            text = { Text(t("协议暂不可用，请稍后重试。"), style = AsterTypography.Body) },
            confirmButton = { AsterPrimaryButton(onClick = { showConsent = false }) { Text(t("知道了"), style = AsterTypography.ButtonLabel) } })
    }
}

private val LoginInk: Color @Composable get() = if (isAsterInDarkTheme()) Color(0xFFF3F4F8) else Color(0xFF15171C)
private val LoginSecondary: Color @Composable get() = if (isAsterInDarkTheme()) Color(0xFF949BB0) else Color(0xFF615E69)
private val loginCanvas: Color @Composable get() = if (isAsterInDarkTheme()) Color(0xFF0B0C10) else Color.White

private val loginDivider: Color @Composable get() = if (isAsterInDarkTheme()) Color.White.copy(alpha = .12f) else Color(0x170F172A)
@Composable
private fun loginFieldSurface(focused: Boolean): Color = if (isAsterInDarkTheme()) {
    if (focused) Color(0xFF1C202E) else Color(0xFF161923)
} else if (focused) Color.White else Color(0xFFF6F7FA)

// Normalized critically damped response for the iOS duration-based spring.
internal val loginSpringCurve = Easing { t ->
    val x = 8f * t
    (1f - (1f + x) * exp(-x)) / (1f - 9f * exp(-8f))
}

private data class LoginBenefit(val image: Int, val titleKey: String, val detailKey: String)

private val loginBenefits = listOf(
    LoginBenefit(R.drawable.welcome_splash, "login.welcome.performance.title", "login.welcome.performance.detail"),
    LoginBenefit(R.drawable.welcome_host, "login.welcome.skills.title", "login.welcome.skills.detail"),
    LoginBenefit(R.drawable.welcome_social, "login.welcome.assistant.title", "login.welcome.assistant.detail"),
    LoginBenefit(R.drawable.welcome_cafe, "login.welcome.devices.title", "login.welcome.devices.detail"),
)

@Composable
private fun LoginWelcomeHeader(language: AppLanguage, compact: Boolean) {
    // Keep the logo's glow inside the scrolling viewport.
    Row(Modifier.padding(top = if (compact) 24.dp else 32.dp, bottom = if (compact) 18.dp else 32.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        LoginBrandLogo(Modifier.size(if (compact) 40.dp else 48.dp), halo = true)
        Text(ConsentCopy.text("welcome", language), modifier = Modifier.semantics { heading() },
            color = LoginInk, style = if (compact) AsterTypography.SectionTitle else AsterTypography.PageTitle)
    }
}

@Composable
private fun LoginWelcome(language: AppLanguage, compact: Boolean, split: Boolean, showArtwork: Boolean) {
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState())
        .padding(horizontal = if (compact) 16.dp else 24.dp).padding(bottom = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally) {
        if (!split) LoginWelcomeHeader(language, compact)
        Column(Modifier.widthIn(max = 360.dp).fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(if (compact) 10.dp else 20.dp)) {
            loginBenefits.forEach { benefit ->
                Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(if (compact) 10.dp else 16.dp)) {
                    if (showArtwork) {
                        Image(painterResource(benefit.image), contentDescription = null,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.size(if (compact) 56.dp else 76.dp, if (compact) 48.dp else 64.dp)
                                .clip(RoundedCornerShape(12.dp)))
                    }
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(L10n.text(benefit.titleKey, language), color = LoginInk, style = AsterTypography.NavigationTitle)
                        Text(L10n.text(benefit.detailKey, language), color = LoginSecondary, style = AsterTypography.SecondaryBody)
                    }
                }
            }
        }
    }
}

@Composable
private fun LoginCloseButton(label: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val dark = isAsterInDarkTheme()
    IconButton(onClick = onClick, modifier = modifier.size(48.dp).semantics { contentDescription = label }) {
        Box(Modifier.size(40.dp)
            .background(if (dark) Color.White.copy(alpha = .08f) else LoginInk.copy(alpha = .05f), CircleShape)
            .border(.5.dp, if (dark) Color.White.copy(alpha = .10f) else Color(0x140F172A), CircleShape),
            contentAlignment = Alignment.Center) {
            AsterIcon(AsterIconName.Close, 15.dp, tint = LoginInk)
        }
    }
}

@Composable
private fun LoginEntryFrame(onBack: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().loginBackground(welcome = false).safeDrawingPadding()) {
        Row(Modifier.fillMaxWidth().padding(start = 16.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack, modifier = Modifier.size(48.dp)) { AsterBackIcon() }
            Spacer(Modifier.weight(1f))
        }
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Column(Modifier.widthIn(max = 360.dp).fillMaxWidth().padding(vertical = 24.dp), content = content)
        }
    }
}

@Composable
internal fun LoginPhonePage(phone: String, busy: Boolean, error: String?, onPhone: (String) -> Unit,
    onSend: () -> Unit, onBack: () -> Unit) {
    val focus = remember { FocusRequester() }
    val keyboard = LocalSoftwareKeyboardController.current
    LaunchedEffect(Unit) { focus.requestFocus(); keyboard?.show() }
    LoginEntryFrame(onBack) {
        LoginBrandLogo(Modifier.size(38.dp))
        Spacer(Modifier.height(16.dp))
        Text(L10n.source("手机号登录"), fontSize = 26.sp, color = LoginInk, fontWeight = FontWeight.SemiBold)
        Text(L10n.source("首次登录手机号将在验证后生成新账号"),
            color = LoginSecondary, fontSize = 14.sp,
            modifier = Modifier.padding(top = 8.dp),
            style = AsterTypography.SecondaryBody)
        Spacer(Modifier.height(28.dp))
        var focused by remember { mutableStateOf(false) }
        val dark = isAsterInDarkTheme()
        val showClear = focused && phone.isNotEmpty() && !busy
        val divider = loginDivider
        val shape = RoundedCornerShape(16.dp)
        Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).background(loginFieldSurface(focused), shape)
            .border(if (focused) 1.5.dp else 1.dp, if (focused) LoginInk else divider, shape)
            .clickable(interactionSource = null, indication = null, enabled = !busy) { focus.requestFocus(); keyboard?.show() }
            .padding(start = 16.dp, end = if (showClear) 8.dp else 14.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("+86", fontSize = 17.sp, color = LoginInk, fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.size(.5.dp, 20.dp).background(divider))
            BasicTextField(phone, onValueChange = { onPhone(it.filter { c -> c in '0'..'9' }.take(11)) },
                modifier = Modifier.weight(1f).focusRequester(focus).onFocusChanged { focused = it.isFocused }
                    .semantics { contentDescription = L10n.source("手机号") },
                enabled = !busy, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                textStyle = TextStyle(color = LoginInk, fontSize = 20.sp, fontWeight = FontWeight.Medium,
                    fontFeatureSettings = "tnum"), cursorBrush = SolidColor(LoginInk), decorationBox = { inner ->
                    Box {
                        if (phone.isEmpty()) Text(L10n.source("请输入手机号"), fontSize = 17.sp,
                            color = if (dark) Color(0xFF687085) else Color(0xFF8A8F9E))
                        inner()
                    }
                })
            if (showClear) {
                val clearLabel = L10n.source("清除")
                val fieldColor = loginFieldSurface(focused)
                IconButton(onClick = { onPhone(""); focus.requestFocus() },
                    modifier = Modifier.size(44.dp).semantics { contentDescription = clearLabel }) {
                    Canvas(Modifier.size(20.dp)) {
                        drawCircle(if (dark) Color.White.copy(alpha = .32f) else Color.Black.copy(alpha = .30f))
                        val arm = size.minDimension * .18f
                        val width = size.minDimension * .09f
                        val diagonal = Offset(arm, arm)
                        val opposite = Offset(arm, -arm)
                        drawLine(fieldColor, center - diagonal, center + diagonal, width, StrokeCap.Round)
                        drawLine(fieldColor, center - opposite, center + opposite, width, StrokeCap.Round)
                    }
                }
            }
        }
        Spacer(Modifier.height(20.dp))
        val valid = phone.length == 11 && phone.startsWith("1") && phone.all { it in '0'..'9' }
        Button(onClick = { keyboard?.hide(); onSend() }, enabled = valid && !busy,
            shape = CircleShape, contentPadding = PaddingValues(0.dp), modifier = Modifier.fillMaxWidth().heightIn(min = 54.dp)
                .semantics { contentDescription = L10n.source("获取验证码") },
            colors = ButtonDefaults.buttonColors(containerColor = LoginInk, contentColor = loginCanvas,
                disabledContainerColor = if (busy) LoginInk else if (dark) Color(0xFF1E222E) else Color(0xFFE9ECF2),
                disabledContentColor = if (dark) Color(0xFF5F667A) else Color(0xFF9BA1B2))) {
            if (busy) AsterActivityIndicator(Modifier, color = loginCanvas)
            else Text(L10n.source("获取验证码"), fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
        }
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 18.dp), style = AsterTypography.SecondaryBody) }
    }
}

@Composable
internal fun LoginCodePage(phone: String, code: String, busy: Boolean, seconds: Int, error: String?,
    onCode: (String) -> Unit, onResend: () -> Unit, onBack: () -> Unit, onHelp: () -> Unit) {
    val focus = remember { FocusRequester() }
    val keyboard = LocalSoftwareKeyboardController.current
    LaunchedEffect(Unit) { focus.requestFocus(); keyboard?.show() }
    val view = LocalView.current
    val digitScale = remember { Animatable(1f) }
    var previousLength by remember { mutableIntStateOf(code.length) }
    var animatedDigit by remember { mutableIntStateOf(-1) }
    LaunchedEffect(code.length) {
        val added = code.length > previousLength
        previousLength = code.length
        animatedDigit = if (added) code.lastIndex else -1
        if (added) {
            view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
            digitScale.snapTo(1.05f)
            digitScale.animateTo(1f, tween(200, easing = loginSpringCurve))
        }
    }
    LoginEntryFrame(onBack) {
        Text(L10n.source("输入6位验证码"), fontSize = 26.sp, color = LoginInk, fontWeight = FontWeight.SemiBold)
        val formatted = if (phone.length == 11) "${phone.take(3)} ${phone.substring(3, 7)} ${phone.takeLast(4)}" else phone
        Text(if (L10n.languageTag.startsWith("en")) "Code sent to $formatted" else "验证码已发至 $formatted",
            Modifier.padding(top = 10.dp), fontSize = 14.sp, color = LoginSecondary, style = AsterTypography.SecondaryBody)
        Spacer(Modifier.height(32.dp))
        BasicTextField(code, onValueChange = { onCode(it.filter { c -> c in '0'..'9' }.take(6)) },
            modifier = Modifier.fillMaxWidth().focusRequester(focus).semantics { contentDescription = L10n.source("6 位验证码") },
            enabled = !busy, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            textStyle = TextStyle(color = Color.Transparent), cursorBrush = SolidColor(Color.Transparent),
            decorationBox = { inner ->
                Box {
                    Box(Modifier.matchParentSize().alpha(0f)) { inner() }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        repeat(6) { index ->
                            val active = index == code.length
                            val shape = RoundedCornerShape(14.dp)
                            val stroke = when {
                                active -> LoginInk
                                index < code.length -> LoginInk.copy(alpha = .28f)
                                else -> loginDivider
                            }
                            Box(Modifier.weight(1f).heightIn(min = 58.dp).graphicsLayer {
                                scaleX = if (index == animatedDigit) digitScale.value else 1f
                                scaleY = scaleX
                            }.background(loginFieldSurface(active), shape)
                                .border(if (active) 1.5.dp else 1.dp, stroke, shape), contentAlignment = Alignment.Center) {
                                Text(code.getOrNull(index)?.toString().orEmpty(), color = LoginInk, fontSize = 26.sp, fontWeight = FontWeight.SemiBold,
                                    textAlign = TextAlign.Center, style = AsterContentTypography.bodyLarge)
                            }
                            if (index < 5) Spacer(Modifier.width(8.dp))
                        }
                    }
                }
            })
        Row(Modifier.fillMaxWidth().padding(top = 18.dp), horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = onResend, enabled = seconds == 0 && !busy, contentPadding = PaddingValues(0.dp),
                colors = ButtonDefaults.textButtonColors(contentColor = if (isAsterInDarkTheme()) Color(0xFF409CFF) else Color(0xFF0066D6),
                    disabledContentColor = if (isAsterInDarkTheme()) Color(0xFF687085) else Color(0xFF8A8F9E))) {
                // Keep countdown updates immediate and digit widths stable.
                Text(if (seconds > 0) { if (L10n.languageTag.startsWith("en")) "Resend in ${seconds}s" else "${seconds}s后重发" } else L10n.source("重新获取"),
                    style = AsterTypography.SecondaryBody)
            }
            TextButton(onClick = onHelp, contentPadding = PaddingValues(0.dp)) { Text(L10n.source("帮助"), color = LoginSecondary,
                style = AsterTypography.SecondaryBody) }
        }
        if (busy) AsterActivityIndicator(Modifier.padding(top = 18.dp).align(Alignment.CenterHorizontally))
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 18.dp), style = AsterTypography.SecondaryBody) }
    }
}
