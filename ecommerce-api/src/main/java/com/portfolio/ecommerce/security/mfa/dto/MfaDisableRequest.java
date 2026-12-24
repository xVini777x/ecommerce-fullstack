package com.portfolio.ecommerce.security.mfa.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Desativação de MFA: exige a senha atual e um código TOTP ainda não usado.
 */
public record MfaDisableRequest(@NotBlank String password, @NotBlank String code) {
}
