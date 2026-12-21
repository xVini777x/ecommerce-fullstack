package com.portfolio.ecommerce.security.auth;

/**
 * Resultado do login: ou a sessão foi concluída ({@code auth}), ou a conta exige
 * MFA e devolve um token de desafio temporário ({@code mfaRequired}).
 */
public record LoginResult(boolean mfaRequired, String mfaToken, AuthResult auth) {

    public static LoginResult mfaRequired(String mfaToken) {
        return new LoginResult(true, mfaToken, null);
    }

    public static LoginResult complete(AuthResult auth) {
        return new LoginResult(false, null, auth);
    }
}
