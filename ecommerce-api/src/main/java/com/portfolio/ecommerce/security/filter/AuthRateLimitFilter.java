package com.portfolio.ecommerce.security.filter;

import com.portfolio.ecommerce.common.dto.ApiError;
import com.portfolio.ecommerce.config.SecurityProperties;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Sliding-window rate limiter for authentication endpoints (login, register,
 * refresh, logout) keyed by client IP. Mitigates credential stuffing and
 * brute-force attacks. In-memory and per-instance by design for this portfolio
 * project; in a multi-instance deployment swap the store for Redis/Bucket4j.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 2)
public class AuthRateLimitFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(AuthRateLimitFilter.class);
    private static final long WINDOW_MS = 60_000L;
    private static final int MAX_TRACKED_CLIENTS = 10_000;

    private final SecurityProperties securityProperties;
    private final ObjectMapper objectMapper;
    private final ConcurrentHashMap<String, Deque<Long>> requestTimestamps = new ConcurrentHashMap<>();

    public AuthRateLimitFilter(SecurityProperties securityProperties, ObjectMapper objectMapper) {
        this.securityProperties = securityProperties;
        this.objectMapper = objectMapper;
    }

    private static final String CSRF_BOOTSTRAP_PATH = "/api/v1/auth/csrf";

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return !securityProperties.rateLimitEnabled()
                || !path.startsWith("/api/v1/auth/")
                || CSRF_BOOTSTRAP_PATH.equals(path);
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        long now = System.currentTimeMillis();
        int limit = securityProperties.authRateLimit();
        String clientKey = resolveClientKey(request);

        Deque<Long> timestamps = requestTimestamps.computeIfAbsent(clientKey, key -> new ArrayDeque<>());
        long retryAfterSeconds;
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && timestamps.peekFirst() <= now - WINDOW_MS) {
                timestamps.pollFirst();
            }
            if (timestamps.size() < limit) {
                timestamps.addLast(now);
                if (requestTimestamps.size() > MAX_TRACKED_CLIENTS) {
                    purgeStaleEntries(now - WINDOW_MS);
                }
                filterChain.doFilter(request, response);
                return;
            }
            long oldest = timestamps.peekFirst();
            retryAfterSeconds = Math.max(1L, ((oldest + WINDOW_MS - now) + 999L) / 1000L);
        }

        // Log only server-validated correlation data; request paths and client
        // addresses are user-controlled and must never reach the log sink.
        log.warn("Rate limit exceeded for auth endpoint (requestId={})", MDC.get(RequestIdFilter.MDC_KEY));
        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(retryAfterSeconds));
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());

        ApiError body = new ApiError(
                LocalDateTime.now(),
                HttpStatus.TOO_MANY_REQUESTS.value(),
                HttpStatus.TOO_MANY_REQUESTS.getReasonPhrase(),
                "Too many authentication requests. Please try again later.",
                request.getRequestURI(),
                Map.of(),
                MDC.get(RequestIdFilter.MDC_KEY));
        try {
            objectMapper.writeValue(response.getOutputStream(), body);
        } catch (Exception ex) {
            log.warn("Could not serialize rate limit response: {}", ex.getMessage());
        }
    }

    private String resolveClientKey(HttpServletRequest request) {
        if (securityProperties.trustForwardedFor()) {
            String forwardedFor = request.getHeader("X-Forwarded-For");
            if (forwardedFor != null && !forwardedFor.isBlank()) {
                return forwardedFor.split(",")[0].trim();
            }
        }
        return request.getRemoteAddr();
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
