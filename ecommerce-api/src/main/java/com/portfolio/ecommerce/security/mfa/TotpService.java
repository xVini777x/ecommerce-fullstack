package com.portfolio.ecommerce.security.mfa;

import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.ByteArrayOutputStream;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Locale;

/**
 * Implementa o TOTP (RFC 6238) com HMAC-SHA1, 6 dígitos e janela de 30s,
 * aceitando ±1 passo para tolerar relógio desincronizado. O segredo é
 * codificado em Base32 (RFC 4648) para compatibilidade com apps autenticadores
 * (Google Authenticator, Authy, etc.).
 */
@Service
public class TotpService {

    private static final String ISSUER = "ecommerce-api";
    private static final int SECRET_BYTES = 20;
    private static final long PERIOD_SECONDS = 30;
    private static final int DIGITS = 6;
    private static final char[] ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".toCharArray();

    private final SecureRandom random = new SecureRandom();

    /** Gera um novo segredo base32 (160 bits de aleatoriedade). */
    public String generateSecret() {
        byte[] bytes = new byte[SECRET_BYTES];
        random.nextBytes(bytes);
        return base32Encode(bytes);
    }

    /** Monta a URI otpauth:// para leitura em um app autenticador (QR code). */
    public String otpauthUri(String secret, String account) {
        String label = URLEncoder.encode(ISSUER + ":" + account, StandardCharsets.UTF_8);
        return "otpauth://totp/" + label + "?secret=" + secret
                + "&issuer=" + URLEncoder.encode(ISSUER, StandardCharsets.UTF_8)
                + "&algorithm=SHA1&digits=" + DIGITS + "&period=" + PERIOD_SECONDS;
    }

    /**
     * Verifica um código de 6 dígitos contra o segredo (janela atual e ±1).
     * Retorna o time-step TOTP aceito (ou {@code null} se inválido), permitindo
     * que o chamador persista o último passo usado e bloqueie replay.
     */
    public Long verifyStep(String secret, String code) {
        if (secret == null || code == null || code.length() != DIGITS) {
            return null;
        }
        byte[] key;
        try {
            key = base32Decode(secret);
        } catch (IllegalArgumentException ex) {
            return null;
        }
        long counter = System.currentTimeMillis() / 1000 / PERIOD_SECONDS;
        for (long offset = -1; offset <= 1; offset++) {
            long candidate = counter + offset;
            if (constantTimeEquals(generate(key, candidate, DIGITS), code)) {
                return candidate;
            }
        }
        return null;
    }

    /** Verifica um código de 6 dígitos contra o segredo (janela atual e ±1). */
    public boolean verify(String secret, String code) {
        return verifyStep(secret, code) != null;
    }

    static String generate(byte[] key, long counter, int digits) {
        try {
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(key, "HmacSHA1"));
            byte[] counterBytes = new byte[8];
            for (int i = 7; i >= 0; i--) {
                counterBytes[i] = (byte) (counter & 0xFF);
                counter >>>= 8;
            }
            byte[] hash = mac.doFinal(counterBytes);
            int offset = hash[hash.length - 1] & 0x0F;
            int binary = ((hash[offset] & 0x7F) << 24)
                    | ((hash[offset + 1] & 0xFF) << 16)
                    | ((hash[offset + 2] & 0xFF) << 8)
                    | (hash[offset + 3] & 0xFF);
            int otp = binary % (int) Math.pow(10, digits);
            return String.format(Locale.ROOT, "%0" + digits + "d", otp);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to compute TOTP code", ex);
        }
    }

    static String base32Encode(byte[] data) {
        StringBuilder sb = new StringBuilder();
        int buffer = 0;
        int bitsLeft = 0;
        for (byte b : data) {
            buffer = (buffer << 8) | (b & 0xFF);
            bitsLeft += 8;
            while (bitsLeft >= 5) {
                sb.append(ALPHABET[(buffer >> (bitsLeft - 5)) & 0x1F]);
                bitsLeft -= 5;
            }
        }
        if (bitsLeft > 0) {
            sb.append(ALPHABET[(buffer << (5 - bitsLeft)) & 0x1F]);
        }
        return sb.toString();
    }

    static byte[] base32Decode(String value) {
        String normalized = value.replaceAll("\\s", "").replace("=", "").toUpperCase(Locale.ROOT);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        int buffer = 0;
        int bitsLeft = 0;
        for (char c : normalized.toCharArray()) {
            int idx = indexOf(c);
            if (idx < 0) {
                throw new IllegalArgumentException("Invalid base32 character: " + c);
            }
            buffer = (buffer << 5) | idx;
            bitsLeft += 5;
            if (bitsLeft >= 8) {
                out.write((buffer >> (bitsLeft - 8)) & 0xFF);
                bitsLeft -= 8;
            }
        }
        return out.toByteArray();
    }

    private static int indexOf(char c) {
        for (int i = 0; i < ALPHABET.length; i++) {
            if (ALPHABET[i] == c) {
                return i;
            }
        }
        return -1;
    }

    private static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(
                a.getBytes(StandardCharsets.UTF_8),
                b.getBytes(StandardCharsets.UTF_8));
    }
}
