package com.portfolio.ecommerce.security.ratelimit;

/**
 * Contrato do limitador de taxa dos endpoints de autenticação, indexado por um
 * identificador de cliente (normalmente o IP confiável). Implementações podem
 * ser em memória (instância única) ou distribuídas via Redis/Bucket4j, para
 * compartilhar o orçamento entre réplicas.
 */
public interface RateLimiter {

    /**
     * Tenta consumir um token para {@code key}.
     *
     * @return a decisão: permitido, ou rejeitado com o número sugerido de
     *         segundos a aguardar antes de tentar novamente (Retry-After).
     */
    RateLimitDecision tryConsume(String key);
}
