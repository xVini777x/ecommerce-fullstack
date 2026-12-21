package com.portfolio.ecommerce.security.jwt;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configuração fortemente tipada do JWT.
 *
 * <p>Os access tokens são assinados com RS256 (RSA). A chave privada ativa pode
 * ser fornecida como PKCS#8 (PEM com cabeçalhos ou Base64 do DER) via
 * {@code app.jwt.private-key-pem}; quando ausente (desenvolvimento/teste), uma
 * chave efêmera é gerada no startup. A chave anterior ({@code previous-*}) é
 * usada para rotação: tokens assinados por ela continuam válidos até expirarem.</p>
 */
@ConfigurationProperties(prefix = "app.jwt")
public record JwtProperties(
        String privateKeyPem,
        String keyId,
        String previousPrivateKeyPem,
        String previousKeyId,
        long expirationMs,
        long refreshExpirationMs,
        String issuer) {

    private static final long DEFAULT_REFRESH_EXPIRATION_MS = 7L * 24 * 60 * 60 * 1000;
    private static final String DEFAULT_ISSUER = "ecommerce-api";
    private static final String DEFAULT_KEY_ID = "signing-key";
    private static final String DEFAULT_PREVIOUS_KEY_ID = "signing-key-previous";

    public JwtProperties {
        if (keyId == null || keyId.isBlank()) {
            keyId = DEFAULT_KEY_ID;
        }
        if (previousKeyId == null || previousKeyId.isBlank()) {
            previousKeyId = DEFAULT_PREVIOUS_KEY_ID;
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
