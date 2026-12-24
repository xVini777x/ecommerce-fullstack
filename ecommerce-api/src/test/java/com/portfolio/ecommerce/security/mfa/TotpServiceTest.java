package com.portfolio.ecommerce.security.mfa;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TotpServiceTest {

    private final TotpService totpService = new TotpService();

    /** Vetores oficiais do RFC 6238 (Apêndice B), HMAC-SHA1 com 8 dígitos. */
    @Test
    void shouldMatchRfc6238TestVectors() {
        byte[] key = "12345678901234567890".getBytes(StandardCharsets.UTF_8);
        // O contador é o time step T = floor(time / 30), não o tempo bruto.
        assertEquals("94287082", TotpService.generate(key, 59L / 30, 8));
        assertEquals("07081804", TotpService.generate(key, 1111111109L / 30, 8));
        assertEquals("14050471", TotpService.generate(key, 1111111111L / 30, 8));
        assertEquals("89005924", TotpService.generate(key, 1234567890L / 30, 8));
        assertEquals("69279037", TotpService.generate(key, 2000000000L / 30, 8));
        assertEquals("65353130", TotpService.generate(key, 20000000000L / 30, 8));
    }

    @Test
    void generatedSecretIsValidBase32AndRoundTrips() {
        String secret = totpService.generateSecret();
        assertNotNull(secret);
        assertFalse(secret.isBlank());

        byte[] decoded = TotpService.base32Decode(secret);
        assertEquals(20, decoded.length);
        assertEquals(secret, TotpService.base32Encode(decoded));
    }

    @Test
    void verifyAcceptsCurrentWindowCode() {
        String secret = totpService.generateSecret();
        long counter = System.currentTimeMillis() / 1000 / 30;
        String code = TotpService.generate(TotpService.base32Decode(secret), counter, 6);

        assertTrue(totpService.verify(secret, code));
    }

    @Test
    void verifyRejectsCodeFromDistantWindow() {
        String secret = totpService.generateSecret();
        long counter = System.currentTimeMillis() / 1000 / 30;
        String wrong = TotpService.generate(TotpService.base32Decode(secret), counter + 10, 6);

        assertFalse(totpService.verify(secret, wrong));
    }

    @Test
    void verifyAcceptsCurrentWindowCodeAndReportsStep() {
        String secret = totpService.generateSecret();
        long counter = System.currentTimeMillis() / 1000 / 30;
        String code = TotpService.generate(TotpService.base32Decode(secret), counter, 6);

        Long step = totpService.verifyStep(secret, code);
        assertNotNull(step);
        assertTrue(Math.abs(step - counter) <= 1);
        assertTrue(totpService.verify(secret, code));
    }

    @Test
    void verifyRejectsInvalidBase32Secret() {
        assertFalse(totpService.verify("invalid-secret!", "123456"));
    }

    @Test
    void verifyAcceptsAdjacentWindowCode() {
        String secret = totpService.generateSecret();
        long counter = System.currentTimeMillis() / 1000 / 30;
        String nextCode = TotpService.generate(TotpService.base32Decode(secret), counter + 1, 6);

        assertTrue(totpService.verify(secret, nextCode));
    }

    @Test
    void verifyRejectsMalformedOrNullCode() {
        String secret = totpService.generateSecret();
        assertFalse(totpService.verify(secret, null));
        assertFalse(totpService.verify(secret, "12345"));
        assertFalse(totpService.verify(null, "123456"));
    }
}
