package com.portfolio.ecommerce.security.auth;

import com.portfolio.ecommerce.config.SecurityProperties;
import com.portfolio.ecommerce.security.jwt.JwtProperties;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Builds the refresh token cookie with hardened attributes:
 * HttpOnly (no JS access), SameSite=Strict (CSRF mitigation), path scoped to
 * the auth endpoints and Secure in production.
 */
@Component
public class RefreshTokenCookieService {

    public static final String COOKIE_NAME = "refresh_token";
    private static final String COOKIE_PATH = "/api/v1/auth";
    private static final String SAME_SITE = "Strict";

    private final JwtProperties jwtProperties;
    private final SecurityProperties securityProperties;

    public RefreshTokenCookieService(JwtProperties jwtProperties, SecurityProperties securityProperties) {
        this.jwtProperties = jwtProperties;
        this.securityProperties = securityProperties;
    }

    public ResponseCookie create(String rawRefreshToken) {
        return ResponseCookie.from(COOKIE_NAME, rawRefreshToken)
                .httpOnly(true)
                .secure(securityProperties.cookieSecure())
                .sameSite(SAME_SITE)
                .path(COOKIE_PATH)
                .maxAge(Duration.ofMillis(jwtProperties.refreshExpirationMs()))
                .build();
    }

    public ResponseCookie clear() {
        return ResponseCookie.from(COOKIE_NAME, "")
                .httpOnly(true)
                .secure(securityProperties.cookieSecure())
                .sameSite(SAME_SITE)
                .path(COOKIE_PATH)
                .maxAge(Duration.ZERO)
                .build();
    }
}
