package com.portfolio.ecommerce.security.mfa.dto;

/**
 * Resposta do início do cadastro de MFA: o segredo base32 e a URI otpauth://
 * para escanear em um app autenticador.
 */
public record MfaEnrollResponse(String secret, String otpauthUri) {
}
