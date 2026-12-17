package com.portfolio.ecommerce.security.auth;

import com.portfolio.ecommerce.security.auth.dto.AuthResponse;

/**
 * Internal result of an authentication operation: the public response body
 * (short-lived access token) and the raw refresh token that must be sent to
 * the client only through a secure HttpOnly cookie.
 */
public record AuthResult(AuthResponse response, String refreshToken) {
}
