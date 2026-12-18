package com.example.aster

/** Only route our plan exhaustion to our checkout; preserve other providers' errors. */
internal object RemoteCreditExhaustion {
    fun matches(text: String): Boolean {
        val lines = text.lineSequence().map { PreviousAppData.diagnosticLine(it.trim()) }.filter { it.isNotEmpty() }.toList()
        val source = lines.firstOrNull { it.startsWith("modelSource:") }?.substringAfter(":")?.trim()
        if (source != null) {
            if (source != "aster-plan") return false
        } else if (!text.contains("($ASTER_ORIGIN/portal#/recharge)") &&
            !text.contains("($ASTER_ORIGIN/portal#/pricing)")) return false
        val messages = lines.take(1) + lines.filter { it.startsWith("rawErrorPreview:") }
        val phrases = listOf("积分额度已用完", "免费额度已用完", "积分已用完", "积分已用尽",
            "credits exhausted", "credits have been exhausted", "credits have been used up", "credit quota exhausted")
        return messages.any { message -> phrases.any { message.contains(it, ignoreCase = true) } }
    }
}
