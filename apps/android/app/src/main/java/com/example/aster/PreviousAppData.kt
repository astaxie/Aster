package com.example.aster

import android.content.Context
import java.security.KeyStore
import javax.crypto.SecretKey

internal object PreviousAppData {
    private const val PREFIX = "lobster"
    private const val PRODUCT = PREFIX + "ai"
    val defaultNames = setOf(PREFIX, PRODUCT, PREFIX + " ai")

    // Old desktop sessions can contain these identifiers in tool events and error cards.
    fun toolName(normalized: String) = when (normalized) {
        PRODUCT + "imagegenerate" -> "asterimagegenerate"
        PRODUCT + "videogenerate" -> "astervideogenerate"
        else -> normalized
    }

    fun diagnosticLine(line: String) = when (line) {
        "modelSource: " + PRODUCT + "-plan" -> "modelSource: aster-plan"
        "provider: " + PRODUCT + "-server" -> "provider: aster-server"
        else -> line
    }

    /** Runs before environment selection, account lookup or analytics consent checks. */
    fun migratePreferences(context: Context) {
        val settings = context.getSharedPreferences("aster_app_settings", Context.MODE_PRIVATE)
        val migrated = "aster.preferences.migrated"
        if (settings.getBoolean(migrated, false)) return

        val stores = listOf("app_settings", "api_environment", "haptics", "rlog_preferences", "account", "installation_consent")
        var complete = true
        for (store in stores) {
            val oldName = PREFIX + "_" + store
            val old = context.getSharedPreferences(oldName, Context.MODE_PRIVATE).all
            if (old.isEmpty()) continue
            val current = context.getSharedPreferences("aster_" + store, Context.MODE_PRIVATE)
            val editor = current.edit()
            for ((name, value) in old) {
                val key = if (store == "account" && name == "yd_id") "provider_id" else name
                if (current.contains(key)) continue
                when (value) {
                    is Boolean -> editor.putBoolean(key, value)
                    is String -> editor.putString(key, value)
                    is Int -> editor.putInt(key, value)
                    is Long -> editor.putLong(key, value)
                    is Float -> editor.putFloat(key, value)
                    is Set<*> -> editor.putStringSet(key, value.filterIsInstance<String>().toSet())
                }
            }
            if (editor.commit()) context.deleteSharedPreferences(oldName) else complete = false
        }
        if (complete) settings.edit().putBoolean(migrated, true).apply()
    }

    // AndroidKeyStore keys are non-exportable. Reuse an existing key to decrypt earlier records.
    fun existingKey(store: KeyStore, alias: String): SecretKey? =
        (store.getKey(alias, null) ?: store.getKey(alias.replaceFirst("aster_", PREFIX + "_"), null)) as? SecretKey
}
