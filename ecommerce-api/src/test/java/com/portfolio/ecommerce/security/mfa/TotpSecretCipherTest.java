package com.portfolio.ecommerce.security.mfa;

import com.portfolio.ecommerce.config.SecurityProperties;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import java.util.Base64;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TotpSecretCipherTest {

    private static final String KEY = Base64.getEncoder().encodeToString(new byte[32]);

    @Test
    void encryptsWithRandomIvAndDecryptsBackToOriginal() {
        TotpSecretCipher cipher = cipher(new SecurityProperties(
                false, List.of(), true, 20, false, false, KEY), new MockEnvironment());

        String first = cipher.encrypt("JBSWY3DPEHPK3PXP");
        String second = cipher.encrypt("JBSWY3DPEHPK3PXP");

        assertTrue(first.startsWith("enc:v1:"));
        assertNotEquals(first, second, "Each encryption should use a fresh random IV");
        assertEquals("JBSWY3DPEHPK3PXP", cipher.decrypt(first));
        assertEquals("JBSWY3DPEHPK3PXP", cipher.decrypt(second));
    }

    @Test
    void nullInputsReturnNullAndLegacyPlaintextIsPreserved() {
        TotpSecretCipher cipher = cipher(new SecurityProperties(
                false, List.of(), true, 20, false, false, KEY), new MockEnvironment());

        assertNull(cipher.encrypt(null));
        assertNull(cipher.decrypt(null));
        assertEquals("LEGACYSECRET", cipher.decrypt("LEGACYSECRET"));
    }

    @Test
    void corruptedOrWrongKeyPayloadFails() {
        TotpSecretCipher cipher = cipher(new SecurityProperties(
                false, List.of(), true, 20, false, false, KEY), new MockEnvironment());
        TotpSecretCipher other = cipher(new SecurityProperties(
                false, List.of(), true, 20, false, false,
                Base64.getEncoder().encodeToString(new byte[]{1, 2, 3, 4, 5, 6, 7, 8,
                        9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24,
                        25, 26, 27, 28, 29, 30, 31, 32})),
                new MockEnvironment());

        String encrypted = cipher.encrypt("SECRET");
        assertThrows(IllegalStateException.class, () -> other.decrypt(encrypted));
        assertThrows(IllegalStateException.class, () -> cipher.decrypt("enc:v1:short"));
        assertThrows(IllegalStateException.class, () -> cipher.decrypt("enc:v1:%%%"));
    }

    @Test
    void invalidConfiguredKeyIsRejected() {
        SecurityProperties invalid = new SecurityProperties(
                false, List.of(), true, 20, false, false, "not-a-32-byte-key");
        assertThrows(IllegalArgumentException.class,
                () -> cipher(invalid, new MockEnvironment()));
    }

    @Test
    void prodProfileRequiresEncryptionKey() {
        SecurityProperties missing = new SecurityProperties(
                false, List.of(), true, 20, false, false, "");
        MockEnvironment prod = new MockEnvironment();
        prod.setActiveProfiles("prod");

        assertThrows(IllegalStateException.class, () -> cipher(missing, prod));
    }

    @Test
    void devProfileWithoutKeyUsesEphemeralKey() {
        SecurityProperties missing = new SecurityProperties(
                false, List.of(), true, 20, false, false, null);
        TotpSecretCipher cipher = cipher(missing, new MockEnvironment());

        String encrypted = cipher.encrypt("EPHEMERAL");
        assertEquals("EPHEMERAL", cipher.decrypt(encrypted));
    }

    private TotpSecretCipher cipher(SecurityProperties properties, MockEnvironment environment) {
        return new TotpSecretCipher(properties, environment);
    }
}
