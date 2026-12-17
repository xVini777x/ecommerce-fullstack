package com.portfolio.ecommerce.security.token;

/**
 * Raised when a refresh token is missing, unknown, expired, revoked or reused.
 */
public class InvalidRefreshTokenException extends RuntimeException {

    public InvalidRefreshTokenException(String message) {
        super(message);
    }
}
