package com.portfolio.ecommerce.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/**
 * Application security settings externalized through environment variables.
 * Wildcard CORS is rejected on startup because credentials (refresh cookie)
 * are allowed.
 */
@ConfigurationProperties(prefix = "app.security")
public record SecurityProperties(
        boolean cookieSecure,
        List<String> corsAllowedOrigins,
        boolean rateLimitEnabled,
        int authRateLimit,
        boolean trustForwardedFor,
        boolean metricsScrapeEnabled,
        String mfaEncryptionKey) {

    private static final int DEFAULT_AUTH_RATE_LIMIT = 20;

    public SecurityProperties {
        corsAllowedOrigins = corsAllowedOrigins == null ? List.of() : corsAllowedOrigins.stream()
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                .toList();
        if (corsAllowedOrigins.stream().anyMatch(origin -> origin.equals("*"))) {
            throw new IllegalArgumentException(
                    "app.security.cors-allowed-origins must list explicit origins (wildcard '*' is not allowed)");
        }
        if (authRateLimit <= 0) {
            authRateLimit = DEFAULT_AUTH_RATE_LIMIT;
        }
    }
}
