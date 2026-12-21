package com.portfolio.ecommerce.security.ratelimit;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Limitador de janela deslizante mantido em memória. Adequado para
 * desenvolvimento e implantações de instância única; para compartilhar o
 * orçamento entre réplicas, use {@link RedisBucket4jRateLimiter}.
 */
public class InMemoryRateLimiter implements RateLimiter {

    private static final long WINDOW_MS = 60_000L;
    private static final int MAX_TRACKED_CLIENTS = 10_000;

    private final int limit;
    private final Map<String, Deque<Long>> requestTimestamps = new ConcurrentHashMap<>();

    public InMemoryRateLimiter(int limit) {
        this.limit = limit;
    }

    @Override
    public RateLimitDecision tryConsume(String key) {
        long now = System.currentTimeMillis();
        Deque<Long> timestamps = requestTimestamps.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && timestamps.peekFirst() <= now - WINDOW_MS) {
                timestamps.pollFirst();
            }
            if (timestamps.size() < limit) {
                timestamps.addLast(now);
                if (requestTimestamps.size() > MAX_TRACKED_CLIENTS) {
                    purgeStaleEntries(now - WINDOW_MS);
                }
                return RateLimitDecision.permit();
            }
            long oldest = timestamps.peekFirst();
            long retryAfterSeconds = Math.max(1L, ((oldest + WINDOW_MS - now) + 999L) / 1000L);
            return RateLimitDecision.reject(retryAfterSeconds);
        }
    }

    private void purgeStaleEntries(long cutoff) {
        requestTimestamps.entrySet().removeIf(entry -> {
            Deque<Long> values = entry.getValue();
            synchronized (values) {
                Long last = values.peekLast();
                return last == null || last <= cutoff;
            }
        });
    }
}
