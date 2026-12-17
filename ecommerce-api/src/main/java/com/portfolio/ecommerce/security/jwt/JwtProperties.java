package com.portfolio.ecommerce.security.jwt;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.nio.charset.StandardCharsets;

/**
 * Strongly typed JWT configuration. Fails fast on startup when the signing
 * secret is missing or too short to safely sign HS256 tokens.
 */
@ConfigurationProperties(prefix = "app.jwt")
public record JwtProperties(
        String secret,
        long expirationMs,
        long refreshExpirationMs,
        String issuer) {

    private static final long DEFAULT_REFRESH_EXPIRATION_MS = 7L * 24 * 60 * 60 * 1000;
    private static final String DEFAULT_ISSUER = "ecommerce-api";

    public JwtProperties {
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalArgumentException("app.jwt.secret must be at least 32 bytes long for HS256");
        }
        if (expirationMs <= 0) {
            throw new IllegalArgumentException("app.jwt.expiration-ms must be positive");
        }
        if (refreshExpirationMs <= 0) {
            refreshExpirationMs = DEFAULT_REFRESH_EXPIRATION_MS;
        }
        if (issuer == null || issuer.isBlank()) {
            issuer = DEFAULT_ISSUER;
        }
    }
}
