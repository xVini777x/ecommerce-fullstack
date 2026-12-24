package com.portfolio.ecommerce.security.mfa;

import com.portfolio.ecommerce.config.SecurityProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * Cifra o segredo TOTP (totp_secret) em repouso com AES-256-GCM. O valor
 * persistido tem o formato {@code enc:v1:<base64(iv || ciphertext+tag)>}.
 *
 * <p>A chave vem de {@code app.security.mfa-encryption-key} (Base64 de 32
 * bytes). No profile {@code prod} a ausência da chave é fatal; em dev/teste
 * uma chave efêmera é gerada para não travar o desenvolvimento local. Valores
 * legados sem o prefixo são tratados como texto puro para compatibilidade.</p>
 */
@Component
public class TotpSecretCipher {

    private static final Logger log = LoggerFactory.getLogger(TotpSecretCipher.class);
    private static final String PREFIX = "enc:v1:";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int KEY_BYTES = 32;
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;

    private final SecretKey key;
    private final SecureRandom random = new SecureRandom();

    public TotpSecretCipher(SecurityProperties properties, Environment environment) {
        String configured = properties.mfaEncryptionKey();
        byte[] rawKey;
        if (configured == null || configured.isBlank()) {
            if (environment.acceptsProfiles(Profiles.of("prod"))) {
                throw new IllegalStateException(
                        "app.security.mfa-encryption-key (MFA_ENCRYPTION_KEY) is required in the prod profile");
            }
            rawKey = new byte[KEY_BYTES];
            random.nextBytes(rawKey);
            log.warn("MFA encryption key not configured; using an ephemeral key (dev/test only)");
        } else {
            rawKey = decodeKey(configured);
        }
        this.key = new SecretKeySpec(rawKey, "AES");
    }

    public String encrypt(String plainText) {
        if (plainText == null) {
            return null;
        }
        try {
            byte[] iv = new byte[IV_BYTES];
            random.nextBytes(iv);
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            byte[] cipherText = cipher.doFinal(plainText.getBytes(StandardCharsets.UTF_8));
            byte[] payload = ByteBuffer.allocate(iv.length + cipherText.length)
                    .put(iv)
                    .put(cipherText)
                    .array();
            return PREFIX + Base64.getEncoder().encodeToString(payload);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to encrypt TOTP secret", ex);
        }
    }

    public String decrypt(String stored) {
        if (stored == null) {
            return null;
        }
        if (!stored.startsWith(PREFIX)) {
            // Compatibilidade com segredos gravados em texto puro por versões anteriores.
            return stored;
        }
        try {
            byte[] payload = Base64.getDecoder().decode(stored.substring(PREFIX.length()));
            if (payload.length <= IV_BYTES) {
                throw new IllegalArgumentException("Invalid encrypted TOTP payload");
            }
            byte[] iv = java.util.Arrays.copyOfRange(payload, 0, IV_BYTES);
            byte[] cipherText = java.util.Arrays.copyOfRange(payload, IV_BYTES, payload.length);
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            return new String(cipher.doFinal(cipherText), StandardCharsets.UTF_8);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to decrypt TOTP secret", ex);
        }
    }

    private static byte[] decodeKey(String value) {
        try {
            byte[] decoded = Base64.getDecoder().decode(value.trim());
            if (decoded.length != KEY_BYTES) {
                throw new IllegalArgumentException(
                        "app.security.mfa-encryption-key must be Base64 of exactly 32 bytes (AES-256)");
            }
            return decoded;
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException(
                    "app.security.mfa-encryption-key must be valid Base64 of 32 bytes (AES-256)", ex);
        }
    }
}
