package com.portfolio.ecommerce.security.auth.dto;

public record CsrfTokenResponse(
        String token,
        String headerName
) {
}
