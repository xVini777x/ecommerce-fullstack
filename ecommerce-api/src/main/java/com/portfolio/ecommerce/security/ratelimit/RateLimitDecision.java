package com.portfolio.ecommerce.security.ratelimit;

/**
 * Resultado de uma verificação de rate limit.
 *
 * @param allowed           se a requisição pode prosseguir
 * @param retryAfterSeconds segundos a aguardar antes de tentar novamente quando {@code allowed} é falso
 */
public record RateLimitDecision(boolean allowed, long retryAfterSeconds) {

    public static RateLimitDecision permit() {
        return new RateLimitDecision(true, 0L);
    }

    public static RateLimitDecision reject(long retryAfterSeconds) {
        return new RateLimitDecision(false, Math.max(1L, retryAfterSeconds));
    }
}
