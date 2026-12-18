package com.example.aster

import org.junit.Assert.*
import org.junit.Test

class AccountClosureTest {
    private val user = LoginUser("a", "owner-a", null, null)
    private class Harness {
        var owner: String? = "owner-a"
        var clears = 0
        val requests = mutableListOf<Pair<Boolean, (Result<String>) -> Unit>>()
        val state = AccountClosureState({ owner }, { _, check, callback -> requests += check to callback }, { clears++; owner = null }, { _, done -> done(Result.success(AsterClosureEligibility(false, false))) })
        fun reply(raw: String) = requests.last().second(Result.success(raw))
        fun ready(user: LoginUser) { state.start(user); reply("""{"code":0,"data":[{"name":"Aster","tips":["会员权益"]}]}""") }
    }
    @Test fun asterReasonsAndUnknownDataFailClosed() {
        assertNull(AsterClosureEligibility.from(java.math.BigDecimal.ZERO, "free").reasonKey)
        assertEquals("closure.aster_credits_reason", AsterClosureEligibility(true, false).reasonKey)
        assertEquals("closure.aster_subscription_reason", AsterClosureEligibility(false, true).reasonKey)
        assertEquals("closure.aster_both_reason", AsterClosureEligibility(true, true).reasonKey)
        assertTrue(runCatching { AsterClosureEligibility.from(null, "free") }.isFailure)
        assertTrue(runCatching { AsterClosureEligibility.from(java.math.BigDecimal.ZERO, "unknown") }.isFailure)
    }
    @Test fun finalCheckBlocksNewCreditsAndLookupFailure() {
        listOf(false, true).forEach { fails ->
            var checks = 0; var deletes = 0
            val state = AccountClosureState({ user.ownerId }, { _, check, done ->
                if (!check) deletes++
                done(Result.success("""{"code":0,"data":[{"name":"Aster","tips":["会员权益"]}]}"""))
            }, { fail("Must preserve login") }, { _, done ->
                checks++
                if (checks == 2 && fails) done(Result.failure(Exception()))
                else done(Result.success(AsterClosureEligibility(checks > 1, false)))
            })
            state.start(user); state.accepted = true; state.submit()
            assertEquals(2, checks); assertEquals(0, deletes)
            assertEquals(if (fails) ClosurePhase.READY else ClosurePhase.BLOCKED, state.phase)
            assertFalse(state.sharedAccountBlocked)
        }
    }
    @Test fun pendingRecheckPreventsDuplicatesAndRejectsAccountSwitch() {
        var owner = user.ownerId; var checks = 0; var deletes = 0
        var pending: ((Result<AsterClosureEligibility>) -> Unit)? = null
        val state = AccountClosureState({ owner }, { _, check, done ->
            if (!check) deletes++
            done(Result.success("""{"code":0,"data":[{"name":"Aster","tips":["会员权益"]}]}"""))
        }, { fail("Must preserve login") }, { _, done ->
            checks++
            if (checks == 1) done(Result.success(AsterClosureEligibility(false, false))) else pending = done
        })
        state.start(user); state.accepted = true; state.submit(); state.submit()
        assertEquals(2, checks)
        owner = "other"; pending!!(Result.success(AsterClosureEligibility(false, false)))
        assertEquals(0, deletes); assertEquals(ClosurePhase.FAILED, state.phase)
    }
    @Test fun riskListPreservesOrderAndOptionalArtwork() {
        val risks = AccountClosureRisk.decodeList("""{"code":0,"data":[{"name":"A","tips":["1","2"],"icon":"https://example.com/a.png"},{"name":"B","tips":[],"icon":{}}]}""")
        assertEquals(listOf("A","B"), risks.map { it.name })
        assertEquals(listOf("1","2"), risks.first().tips)
        assertEquals("https://example.com/a.png", risks.first().iconUrl)
        assertNull(risks.last().iconUrl)
    }
    @Test fun malformedResponsesNeverPermitDeletion() {
        for (raw in listOf("{}", """{"code":0,"data":[]}""", """{"code":0,"data":{}}""",
            """{"code":10001,"data":[{"name":"A","tips":[]}]}""", """{"code":0,"data":[{"name":" ","tips":[]}]}""")) {
            val h = Harness()
            h.state.start(user); h.reply(raw); h.state.accepted = true; h.state.submit()
            assertEquals(ClosurePhase.FAILED, h.state.phase)
            assertEquals(1, h.requests.size)
        }
    }
    @Test fun rawCodesRemainDistinct() {
        assertEquals(ClosureResult.SUCCESS, closureResult(0))
        assertEquals(ClosureResult.BLOCKED, closureResult(2005))
        assertEquals(ClosureResult.FAILURE, closureResult(2035))
    }
    @Test fun uncheckedOrRevokedConsentNeverSubmits() {
        val h = Harness(); h.ready(user)
        h.state.submit()
        assertEquals(1, h.requests.size)
        assertEquals("closure.accept_error", h.state.message)
        h.state.accepted = true
        assertTrue(h.state.confirm())
        h.state.accepted = false
        h.state.submit()
        assertEquals(1, h.requests.size)
        assertEquals(2, h.state.agreementPrompt)
    }
    @Test fun doubleSubmitSendsOnlyOneDeleteAndSuccessClearsSession() {
        val h = Harness(); h.ready(user); h.state.accepted = true
        h.state.submit(); h.state.submit()
        assertEquals(2, h.requests.size)
        assertFalse(h.requests.last().first)
        h.reply("{\"code\":0}")
        assertEquals(ClosurePhase.SUCCESS, h.state.phase)
        assertEquals(1, h.clears)
    }
    @Test fun serverBalanceBlockPreservesLogin() {
        val h = Harness(); h.ready(user); h.state.accepted = true; h.state.submit()
        h.reply("{\"code\":2005}")
        assertEquals(ClosurePhase.BLOCKED, h.state.phase)
        assertEquals(0, h.clears)
    }
    @Test fun staleSuccessCannotLogOutAnotherAccount() {
        val h = Harness(); h.ready(user); h.state.accepted = true; h.state.submit()
        h.owner = "owner-b"; h.reply("{\"code\":0}")
        assertEquals(ClosurePhase.FAILED, h.state.phase)
        assertEquals(0, h.clears)
    }
    @Test fun malformedAndFailedDeleteKeepSessionAndAllowRetry() {
        listOf("{}", "{\"code\":0.5}", "{\"code\":3007}").forEach { raw ->
            val h = Harness(); h.ready(user); h.state.accepted = true; h.state.submit(); h.reply(raw)
            assertEquals(ClosurePhase.READY, h.state.phase)
            assertEquals(0, h.clears)
        }
    }
    @Test fun switchingAccountDuringCheckRejectsResponse() {
        val h = Harness(); h.state.start(user); h.owner = "owner-b"; h.reply("{\"data\":{}}")
        assertEquals(ClosurePhase.FAILED, h.state.phase)
    }
    @Test fun oldCheckCannotOverwriteNewVisit() {
        val h = Harness(); h.state.start(user); val old = h.requests.last().second
        h.ready(user); old(Result.failure(Exception()))
        assertEquals("Aster", h.state.risks.single().name)
        assertEquals(ClosurePhase.READY, h.state.phase)
    }
    @Test fun accountAndDeletionWarningsAreLocalized() {
        val keys = listOf("aster", "aster_benefits", "aster_credits_reason", "aster_subscription_reason",
            "aster_both_reason", "balance_error", "related_data", "accept", "accept_error", "notice", "back")
        AppLanguage.entries.forEach { language ->
            keys.forEach { assertFalse(closureText("closure.$it", language).startsWith("closure.")) }
            assertEquals("Aster", closureText("closure.aster", language))
            assertTrue(closureText("closure.notice", language).contains("Aster"))
        }
        assertTrue(closureText("closure.notice", AppLanguage.SIMPLIFIED_CHINESE).contains("无法恢复"))
        assertTrue(closureText("closure.notice", AppLanguage.ENGLISH).contains("permanently"))
    }
}
