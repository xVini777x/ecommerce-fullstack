package com.portfolio.ecommerce.security.auth.dto;

public record AuthResponse(
        String token,
        String tokenType,
        String email,
        String name,
        String role
) {
}
