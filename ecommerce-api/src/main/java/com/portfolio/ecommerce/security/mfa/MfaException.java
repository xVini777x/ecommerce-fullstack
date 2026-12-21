package com.portfolio.ecommerce.security.mfa;

/**
 * Sinaliza uma falha na autenticação por MFA (código TOTP inválido ou token de
 * desafio expirado). Mapeada para 401 pelo handler global.
 */
public class MfaException extends RuntimeException {

    public MfaException(String message) {
        super(message);
    }
}
