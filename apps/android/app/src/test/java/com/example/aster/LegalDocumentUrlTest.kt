package com.example.aster

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LegalDocumentUrlTest {
    @Test fun acceptsSecureHostedDocuments() {
        assertTrue(LegalDocumentUrl.isAllowed("https://aster.thinkinai.xyz/privacy"))
    }

    @Test fun rejectsUnsafeOrMalformedDocuments() {
        assertFalse(LegalDocumentUrl.isAllowed("http://aster.thinkinai.xyz/privacy"))
        assertFalse(LegalDocumentUrl.isAllowed("javascript:alert(1)"))
        assertFalse(LegalDocumentUrl.isAllowed("https:///privacy.html"))
        assertFalse(LegalDocumentUrl.isAllowed("https://user@example.com/privacy.html"))
    }
}
