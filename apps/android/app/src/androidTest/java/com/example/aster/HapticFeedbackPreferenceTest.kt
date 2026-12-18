package com.example.aster

import android.content.Context
import android.view.View
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class HapticFeedbackPreferenceTest {
    @Test fun preferencePersistsAndDisabledFeedbackIsSuppressed() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val context = instrumentation.targetContext
        val previous = AsterHaptics.isEnabled(context)
        try {
            AsterHaptics.setEnabled(context, false)
            assertFalse(AsterHaptics.isEnabled(context.createConfigurationContext(context.resources.configuration)))
            instrumentation.runOnMainSync {
                val view = RecordingHapticView(context)
                AsterHaptics.play(view, AsterHaptics.Event.SelectionChanged)
                assertEquals(0, view.feedbackCount)
                AsterHaptics.setEnabled(context, true)
                assertTrue(AsterHaptics.isEnabled(context))
                AsterHaptics.play(view, AsterHaptics.Event.SelectionChanged)
                assertEquals(1, view.feedbackCount)
            }
        } finally {
            AsterHaptics.setEnabled(context, previous)
        }
    }

    @Test fun enablingConfirmsOnceWhileDisablingAndRestoringStaySilent() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val context = instrumentation.targetContext
        val previous = AsterHaptics.isEnabled(context)
        try {
            instrumentation.runOnMainSync {
                val view = RecordingHapticView(context)
                AsterHaptics.setEnabled(context, false)
                AsterHaptics.setEnabledFromUser(view, true)
                assertTrue(AsterHaptics.isEnabled(context))
                assertEquals(1, view.feedbackCount)
                AsterHaptics.setEnabledFromUser(view, true)
                assertEquals(1, view.feedbackCount)
                AsterHaptics.setEnabledFromUser(view, false)
                assertFalse(AsterHaptics.isEnabled(context))
                AsterHaptics.play(view, AsterHaptics.Event.PrimaryAction)
                assertEquals(1, view.feedbackCount)
                AsterHaptics.setEnabled(context, true)
                assertEquals(1, view.feedbackCount)
            }
        } finally {
            AsterHaptics.setEnabled(context, previous)
        }
    }

    private class RecordingHapticView(context: Context) : View(context) {
        var feedbackCount = 0
        override fun isAttachedToWindow() = true
        override fun isShown() = true
        override fun getWindowVisibility() = VISIBLE
        override fun performHapticFeedback(feedbackConstant: Int): Boolean {
            feedbackCount++
            return true
        }
    }
}
