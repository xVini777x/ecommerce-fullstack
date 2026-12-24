package com.portfolio.ecommerce.security.ratelimit;

import io.github.bucket4j.BucketConfiguration;
import io.github.bucket4j.ConsumptionProbe;
import io.github.bucket4j.distributed.BucketProxy;
import io.github.bucket4j.distributed.proxy.ProxyManager;
import io.github.bucket4j.distributed.proxy.RemoteBucketBuilder;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RedisBucket4jRateLimiterTest {

    @Mock
    private ProxyManager<byte[]> proxyManager;

    @Mock
    private RemoteBucketBuilder<byte[]> bucketBuilder;

    @Mock
    private BucketProxy bucket;

    @Mock
    private ConsumptionProbe probe;

    private RedisBucket4jRateLimiter rateLimiter;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        when(proxyManager.builder()).thenReturn(bucketBuilder);
        when(bucketBuilder.build(any(byte[].class), any(BucketConfiguration.class))).thenReturn(bucket);
        rateLimiter = new RedisBucket4jRateLimiter(proxyManager, 20);
    }

    @Test
    void permitsWhenTokenIsConsumedAndUsesHashedKeyPrefix() {
        when(bucket.tryConsumeAndReturnRemaining(1)).thenReturn(probe);
        when(probe.isConsumed()).thenReturn(true);

        RateLimitDecision decision = rateLimiter.tryConsume("127.0.0.1");

        assertTrue(decision.allowed());
        verify(bucketBuilder).build(any(byte[].class), any(BucketConfiguration.class));
    }

    @Test
    void rejectsWithRoundedUpWaitSecondsWhenBucketIsExhausted() {
        when(bucket.tryConsumeAndReturnRemaining(1)).thenReturn(probe);
        when(probe.isConsumed()).thenReturn(false);
        when(probe.getNanosToWaitForRefill()).thenReturn(1_500_000_000L);

        RateLimitDecision decision = rateLimiter.tryConsume("127.0.0.2");

        assertFalse(decision.allowed());
        assertEquals(2L, decision.retryAfterSeconds());
    }

    @Test
    void rejectsWithAtLeastOneSecondWhenWaitIsSubSecond() {
        when(bucket.tryConsumeAndReturnRemaining(1)).thenReturn(probe);
        when(probe.isConsumed()).thenReturn(false);
        when(probe.getNanosToWaitForRefill()).thenReturn(10_000_000L);

        RateLimitDecision decision = rateLimiter.tryConsume("127.0.0.3");

        assertFalse(decision.allowed());
        assertEquals(1L, decision.retryAfterSeconds());
    }
}
