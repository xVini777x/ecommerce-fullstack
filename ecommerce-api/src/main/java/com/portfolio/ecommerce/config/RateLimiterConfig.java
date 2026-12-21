package com.portfolio.ecommerce.config;

import com.portfolio.ecommerce.security.ratelimit.InMemoryRateLimiter;
import com.portfolio.ecommerce.security.ratelimit.RateLimiter;
import com.portfolio.ecommerce.security.ratelimit.RedisBucket4jRateLimiter;
import io.github.bucket4j.distributed.ExpirationAfterWriteStrategy;
import io.github.bucket4j.distributed.proxy.ProxyManager;
import io.github.bucket4j.redis.lettuce.cas.LettuceBasedProxyManager;
import io.lettuce.core.RedisClient;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;

import java.time.Duration;

/**
 * Seleciona o backend do rate limit de autenticação via
 * {@code app.security.rate-limit-backend}: {@code memory} (padrão, uma
 * instância) ou {@code redis} (Bucket4j distribuído via Lettuce).
 */
@Configuration
public class RateLimiterConfig {

    @Bean
    @ConditionalOnProperty(name = "app.security.rate-limit-backend", havingValue = "memory", matchIfMissing = true)
    RateLimiter inMemoryRateLimiter(SecurityProperties properties) {
        return new InMemoryRateLimiter(properties.authRateLimit());
    }

    @Bean
    @ConditionalOnProperty(name = "app.security.rate-limit-backend", havingValue = "redis")
    RateLimiter redisRateLimiter(RedisConnectionFactory connectionFactory, SecurityProperties properties) {
        // O projeto usa Redis standalone via Lettuce (veja docker-compose.yml).
        LettuceConnectionFactory lettuce = (LettuceConnectionFactory) connectionFactory;
        RedisClient redisClient = (RedisClient) lettuce.getNativeClient();

        ProxyManager<byte[]> proxyManager = LettuceBasedProxyManager.builderFor(redisClient)
                .withExpirationStrategy(ExpirationAfterWriteStrategy
                        .basedOnTimeForRefillingBucketUpToMax(Duration.ofMinutes(2)))
                .build();

        return new RedisBucket4jRateLimiter(proxyManager, properties.authRateLimit());
    }
}
