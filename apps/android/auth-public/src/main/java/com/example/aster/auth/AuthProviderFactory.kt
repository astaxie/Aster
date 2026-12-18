package com.example.aster.auth

import android.app.Activity
import android.content.Context
import android.net.Uri
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

/** The public app uses the same Aster browser account as the desktop and iOS apps. */
object AuthProviderFactory {
    fun create(): AuthProvider = BrowserAuthProvider
}

private object BrowserAuthProvider : AuthProvider {
    override val isAvailable = true
    override val supportsPhoneLogin = false
    override val browserLogin: BrowserAccountLogin = AsterBrowserLogin
    override fun configurationError(context: Context): String? = null
    override fun initialize(context: Context) = Unit
    override fun currentSession(context: Context): AuthSession =
        error("浏览器账号不使用 Android 账号会话")
    override fun sendCode(activity: Activity, phone: String, callback: (Result<Unit>) -> Unit) =
        callback(Result.failure(IllegalStateException("当前登录服务不支持手机号登录")))
    override fun verifyCode(context: Context, phone: String, code: String, callback: (Result<Unit>) -> Unit) =
        callback(Result.failure(IllegalStateException("当前登录服务不支持手机号登录")))
    override fun exchangePhoneLogin(context: Context, callback: (Result<AuthSession>) -> Unit) =
        callback(Result.failure(IllegalStateException("当前登录服务不支持手机号登录")))
    override fun logout(context: Context) = Unit
}

private object AsterBrowserLogin : BrowserAccountLogin {
    private const val CALLBACK = "aster://auth/callback"
    // Android cannot depend on the application's R class from the auth module.
    override val logoResource: Int = android.R.drawable.ic_menu_myplaces

    override fun entryUri(origin: String): Uri {
        val state = UUID.randomUUID().toString().replace("-", "")
        return Uri.parse(origin).buildUpon()
            .appendPath("login")
            .appendQueryParameter("source", "aster")
            .appendQueryParameter("state", state)
            .appendQueryParameter("redirect_uri", CALLBACK)
            .build()
    }

    override fun callbackCode(uri: Uri): String? {
        if (uri.toString().substringBefore('?') != CALLBACK || uri.fragment != null ||
            uri.queryParameterNames != setOf("state", "code") || uri.getQueryParameters("state").size != 1) return null
        return uri.getQueryParameters("code").singleOrNull()?.takeIf {
            it.isNotBlank() && it.length <= 4096 && it.none(Char::isISOControl)
        }
    }

    override fun exchange(origin: String, code: String): BrowserAccountGrant {
        require(code.isNotBlank() && code.length <= 4096)
        val connection = URL(origin.trimEnd('/') + "/api/auth/exchange").openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = 20_000
            connection.readTimeout = 30_000
            connection.instanceFollowRedirects = false
            connection.useCaches = false
            connection.setRequestProperty("Accept", "application/json")
            connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            connection.doOutput = true
            connection.outputStream.use {
                it.write(JSONObject().put("authCode", code).toString().toByteArray(Charsets.UTF_8))
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.use { input ->
                val output = java.io.ByteArrayOutputStream()
                val buffer = ByteArray(8192)
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    require(output.size() + count <= 1_048_576)
                    output.write(buffer, 0, count)
                }
                output.toString("UTF-8")
            } ?: ""
            val envelope = runCatching { JSONObject(body) }.getOrElse {
                throw IllegalStateException("登录服务响应格式错误")
            }
            val responseCode = envelope.optInt("code", -1)
            if (status !in 200..299 || responseCode != 0) {
                throw IllegalStateException(envelope.optString("message").takeIf(String::isNotBlank) ?: "登录失败")
            }
            val data = envelope.optJSONObject("data") ?: error("认证响应缺少 data")
            val access = data.optString("accessToken").takeIf(String::isNotBlank) ?: error("认证响应缺少 accessToken")
            val refresh = data.optString("refreshToken").takeIf(String::isNotBlank) ?: error("认证响应缺少 refreshToken")
            val user = data.optJSONObject("user") ?: error("认证响应缺少 user")
            fun field(key: String) = (user.opt(key) as? String)?.trim()?.takeIf(String::isNotEmpty)
            val accountId = requireNotNull(field("userId"))
            val userId = field("yid") ?: accountId
            return BrowserAccountGrant(
                AuthIdentity(accountId, userId, null, field("nickname"), field("avatarUrl"), origin),
                access, refresh,
            )
        } finally {
            connection.disconnect()
        }
    }
}
