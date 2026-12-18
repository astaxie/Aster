package com.example.aster

import java.math.BigDecimal
import java.net.URL
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class ProfileContentProviderTest {
    private val user = LoginUser("user-1", "owner-1", null, "登录昵称")
    private val credentials = ProfileCredentials("session", "login")

    @Test fun remoteProUsesCurrentAccountProgressAndTheCreditPortal() {
        val language = AppLanguage.SIMPLIFIED_CHINESE
        val origin = URL("https://accounts.example.test:8443/api/user/profile-summary")
        val first = ProfileContent(null, "Aster", "9000", creditCheckoutEnabled = true,
            plan = ProfilePlan(true, 12550, 12550, true))
        val offer = remoteProUpgrade(first, language)
        assertEquals(usageText("upgrade_first", language, "125.5"), offer.message)
        assertEquals("https://accounts.example.test:8443/portal#/recharge", offer.checkout?.creditCheckoutUrl(origin))

        val partial = first.copy(plan = ProfilePlan(true, 12550, 9, false))
        val progress = remoteProUpgrade(partial, AppLanguage.ENGLISH)
        assertEquals("Upgrade to Pro automatically when your total top-ups reach ¥125.5 after refunds. " +
            "¥0.09 to go. You can choose your top-up amount.", progress.message)
        assertEquals(partial, progress.checkout)
        val unavailable = remoteProUpgrade(partial.copy(creditCheckoutEnabled = false), language)
        assertEquals(null, unavailable.checkout)
        assertEquals(true, unavailable.message.endsWith(usageText("upgrade_unavailable", language)))
    }

    @Test fun remoteProNeverPromptsForDuplicateOrUnverifiedPayment() {
        val language = AppLanguage.ENGLISH
        val basic = ProfileContent(null, "Aster", null, creditCheckoutEnabled = true)
        val active = basic.copy(plan = ProfilePlan(false, 10000, 10000, true))
        val met = basic.copy(plan = ProfilePlan(true, 10000, 0, false))
        assertEquals("This account already has Pro. Check remote access again.", remoteProUpgrade(active, language).message)
        assertEquals(usageText("upgrade_review", language), remoteProUpgrade(met, language).message)
        listOf(null, active, met, basic, basic.copy(plan = ProfilePlan(true, 10000, 10001, false)),
            basic.copy(creditCheckoutEnabled = null, plan = ProfilePlan(true, 10000, 10000, true)),
            basic.copy(creditCheckoutEnabled = null, subscription = ProfileSubscription("free", null, null)),
        ).forEach { assertEquals(null, remoteProUpgrade(it, language).checkout) }
    }

    @Test fun accountTierOverridesSubscriptionsAndProgressUsesMoneyRatherThanCredits() {
        val upgrade = JSONObject().put("paidFen", 9999).put("thresholdFen", 10000).put("remainingFen", 1).put("firstRecharge", false)
        val data = JSONObject().put("tier", "basic").put("creditCheckoutEnabled", false).put("proUpgrade", upgrade)
            .put("totalCreditsRemaining", 12000).put("creditItems", org.json.JSONArray())
        val provider = ProfileContentProvider(
            ProfileSummaryApi { ProfileSummary(null, BigDecimal("12000"), creditCheckoutEnabled = data.creditCheckoutEnabled(),
                plan = data.profilePlan()) },
            ProfileTokenProvider { _, _, _ -> "token" },
            ProfileSubscriptionApi { throw AssertionError("The profile already has a tier") },
        )
        val content = provider.fetch(user, credentials)
        val plan = checkNotNull(content.plan)
        assertEquals(plan, UsageParser.balance(data).plan)
        assertEquals("Basic", plan.title(AppLanguage.ENGLISH))
        assertEquals("基础版", plan.title(AppLanguage.SIMPLIFIED_CHINESE))
        val message = checkNotNull(plan.upgradeMessage(AppLanguage.SIMPLIFIED_CHINESE, content.creditCheckoutEnabled))
        assertEquals(true, message.contains("¥100") && message.contains("¥0.01") && message.contains("暂未开放"))
        data.put("tier", "pro")
        val manual = checkNotNull(provider.fetch(user, credentials).plan)
        assertEquals("Pro", manual.title(AppLanguage.SIMPLIFIED_CHINESE))
        assertEquals(usageText("upgrade_custom", AppLanguage.ENGLISH), manual.upgradeMessage(AppLanguage.ENGLISH, true))
        data.put("tier", "basic")
        upgrade.put("remainingFen", 0).put("paidFen", 10000)
        val reviewed = checkNotNull(data.profilePlan())
        assertEquals(false, reviewed.canUpgrade)
        assertEquals(usageText("upgrade_review", AppLanguage.ENGLISH), reviewed.upgradeMessage(AppLanguage.ENGLISH, true))
    }

    @Test fun firstTopUpHasMinimumForBothBasicAndManualProAccounts() {
        val upgrade = JSONObject().put("paidFen", 0).put("thresholdFen", 10000).put("remainingFen", 10000).put("firstRecharge", true)
        val data = JSONObject().put("tier", "basic").put("creditCheckoutEnabled", true).put("proUpgrade", upgrade)
        val language = AppLanguage.SIMPLIFIED_CHINESE
        assertEquals(usageText("upgrade_first", language, "100"), data.profilePlan()?.upgradeMessage(language, true))
        val manual = checkNotNull(data.put("tier", "pro").profilePlan())
        assertEquals(false, manual.canUpgrade)
        assertEquals(usageText("upgrade_first_pro", language, "100"), manual.upgradeMessage(language, true))
    }

    @Test fun profileRefreshPreservesCheckoutCapabilityAndUpdatesBalance() {
        val origin = URL("https://accounts.example.test:8443/api/user/profile-summary")
        val data = JSONObject()
        var credits = BigDecimal(1000)
        val provider = ProfileContentProvider(
            ProfileSummaryApi { ProfileSummary(null, credits, creditCheckoutEnabled = data.creditCheckoutEnabled()) },
            ProfileTokenProvider { _, _, _ -> "token" },
            ProfileSubscriptionApi { ProfileSubscription("free", "免费", "Free") },
        )
        assertEquals(null, provider.fetch(user, credentials).creditCheckoutEnabled)
        data.put("creditCheckoutEnabled", false)
        val disabled = provider.fetch(user, credentials)
        assertEquals(false, disabled.creditCheckoutEnabled)
        assertEquals(null, disabled.creditCheckoutUrl(origin))
        data.put("creditCheckoutEnabled", true)
        val enabled = provider.fetch(user, credentials)
        assertEquals("1000", enabled.creditsBalance)
        assertEquals("https://accounts.example.test:8443/portal#/recharge", enabled.creditCheckoutUrl(origin))
        credits = BigDecimal(2000)
        val returned = provider.fetch(user, credentials)
        assertEquals("2000", returned.creditsBalance)
        assertEquals(enabled.creditCheckoutUrl(origin), returned.creditCheckoutUrl(origin))
    }

    @Test fun prefersValidatedProfileAvatarAndFallsBackToTheSignedInAccount() {
        val login = user.copy(avatarUrl = "https://example.test/login.jpg")
        fun resolved(profile: String?) = ProfileContent.from(ProfileSummary(null, null, profile), login).avatarUrl
        assertEquals("https://example.test/profile.jpg", resolved(" https://example.test/profile.jpg "))
        assertEquals(login.avatarUrl, resolved("file:///avatar.jpg"))
        assertEquals(login.avatarUrl, resolved("https://"))
        assertEquals(login.avatarUrl, resolved("https://example.test:99999/avatar.jpg"))
        assertEquals(null, validatedAvatarUrl("  "))
    }

    @Test
    fun fetchesProfileSummaryAndBuildsCreditsPresentation() {
        val refreshFlags = mutableListOf<Boolean>()
        val provider = ProfileContentProvider(
            api = ProfileSummaryApi { token ->
                assertEquals("access-token", token)
                ProfileSummary(" 测试用户 ", BigDecimal("5300.50"))
            },
            tokens = ProfileTokenProvider { _, _, refresh ->
                refreshFlags += refresh
                "access-token"
            },
        )

        assertEquals(ProfileContent("测试用户", "测试用户", "5300.5"), provider.fetch(user, credentials))
        assertEquals(listOf(false), refreshFlags)
    }

    @Test
    fun refreshesExpiredAccessTokenOnce() {
        val requestedTokens = mutableListOf<String>()
        var tokenCalls = 0
        val provider = ProfileContentProvider(
            api = ProfileSummaryApi { token ->
                requestedTokens += token
                if (token == "expired-token") throw ProfileHttpException(401, "expired")
                ProfileSummary(null, BigDecimal.ZERO)
            },
            tokens = ProfileTokenProvider { _, _, _ ->
                tokenCalls += 1
                if (tokenCalls == 1) "expired-token" else "refreshed-token"
            },
        )

        assertEquals(ProfileContent(null, "登录昵称", "0"), provider.fetch(user, credentials))
        assertEquals(listOf("expired-token", "refreshed-token"), requestedTokens)
        assertEquals(2, tokenCalls)
    }

    @Test fun businessCodeExpiryUsesRejectedTokenAndRetriesOnlyOnce() {
        var reads = 0
        val provider = ProfileContentProvider(
            api = ProfileSummaryApi { token ->
                reads++
                if (token == "old") throw ProfileHttpException(200, "expired", 40101)
                ProfileSummary(null, BigDecimal.ZERO)
            },
            tokens = object : ProfileTokenProvider {
                override fun accessToken(user: LoginUser, credentials: ProfileCredentials, forceRefresh: Boolean) = "old"
                override fun refreshAccessToken(user: LoginUser, credentials: ProfileCredentials, rejectedToken: String): String {
                    assertEquals("old", rejectedToken)
                    return "new"
                }
            },
        )
        assertEquals("0", provider.fetch(user, credentials).creditsBalance)
        assertEquals(2, reads)
    }

    @Test(expected = ProfileHttpException::class)
    fun doesNotRetryNonAuthorizationFailures() {
        var tokenCalls = 0
        val provider = ProfileContentProvider(
            api = ProfileSummaryApi { throw ProfileHttpException(500, "failed") },
            tokens = ProfileTokenProvider { _, _, _ -> tokenCalls += 1; "token" },
        )
        try {
            provider.fetch(user, credentials)
        } finally {
            assertEquals(1, tokenCalls)
        }
    }

    @Test
    fun clampsNegativeCreditsAndFallsBackForBlankNickname() {
        val content = ProfileContent.from(ProfileSummary("  ", BigDecimal("-2.4")), user)
        assertEquals(ProfileContent(null, "登录昵称", "0"), content)
    }

    @Test
    fun keepsMissingCreditsUnavailableInsteadOfInventingZero() {
        val content = ProfileContent.from(ProfileSummary(null, null), user)
        assertEquals(ProfileContent(null, "登录昵称", null), content)
    }
}
