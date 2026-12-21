package com.portfolio.ecommerce.security.mfa.dto;

import jakarta.validation.constraints.NotBlank;

public record MfaConfirmRequest(@NotBlank String code) {
}
