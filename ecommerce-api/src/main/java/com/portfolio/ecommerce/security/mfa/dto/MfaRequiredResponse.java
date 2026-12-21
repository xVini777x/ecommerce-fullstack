package com.portfolio.ecommerce.security.mfa.dto;

/**
 * Resposta do login quando a conta exige MFA: indica o desafio e devolve o
 * token temporário (5 min) a ser apresentado em {@code /mfa/verify}.
 */
public record MfaRequiredResponse(boolean mfaRequired, String mfaToken) {
}
