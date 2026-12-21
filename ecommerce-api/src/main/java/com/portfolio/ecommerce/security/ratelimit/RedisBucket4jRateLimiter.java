package com.portfolio.ecommerce.security.ratelimit;

import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.BucketConfiguration;
import io.github.bucket4j.ConsumptionProbe;
import io.github.bucket4j.distributed.proxy.ProxyManager;

import java.nio.charset.StandardCharsets;
import java.time.Duration;

/**
 * Limitador distribuído baseado em um token bucket do Bucket4j persistido no
 * Redis. O orçamento é compartilhado entre todas as instâncias que apontam
 * para o mesmo servidor Redis.
 */
public class RedisBucket4jRateLimiter implements RateLimiter {

    private static final String KEY_PREFIX = "rate:auth:";

    private final ProxyManager<byte[]> proxyManager;
    private final BucketConfiguration configuration;

    public RedisBucket4jRateLimiter(ProxyManager<byte[]> proxyManager, int limit) {
        this.proxyManager = proxyManager;
        // Orçamento de `limit` tokens por minuto, recarregado continuamente.
        this.configuration = BucketConfiguration.builder()
                .addLimit(Bandwidth.simple(limit, Duration.ofMinutes(1)))
                .build();
    }

    @Override
    public RateLimitDecision tryConsume(String key) {
        byte[] redisKey = (KEY_PREFIX + key).getBytes(StandardCharsets.UTF_8);
        Bucket bucket = proxyManager.builder().build(redisKey, configuration);
        ConsumptionProbe probe = bucket.tryConsumeAndReturnRemaining(1);
        if (probe.isConsumed()) {
            return RateLimitDecision.permit();
        }
        long seconds = (probe.getNanosToWaitForRefill() + 999_999_999L) / 1_000_000_000L;
        return RateLimitDecision.reject(seconds);
    }
}
