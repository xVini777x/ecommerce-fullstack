package com.portfolio.ecommerce.security.filter;

import com.portfolio.ecommerce.common.dto.ApiError;
import com.portfolio.ecommerce.config.SecurityProperties;
import com.portfolio.ecommerce.security.ratelimit.RateLimitDecision;
import com.portfolio.ecommerce.security.ratelimit.RateLimiter;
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
import java.util.Map;

/**
 * Rate limiter para endpoints de autenticação (login, cadastro, refresh,
 * logout) indexado pelo IP do cliente. Mitiga credential stuffing e força
 * bruta. O algoritmo é delegado a um {@link RateLimiter}, que pode ser em
 * memória (instância única) ou distribuído via Redis/Bucket4j.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 2)
public class AuthRateLimitFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(AuthRateLimitFilter.class);
    private static final String CSRF_BOOTSTRAP_PATH = "/api/v1/auth/csrf";

    private final SecurityProperties securityProperties;
    private final ObjectMapper objectMapper;
    private final RateLimiter rateLimiter;

    public AuthRateLimitFilter(
            SecurityProperties securityProperties, ObjectMapper objectMapper, RateLimiter rateLimiter) {
        this.securityProperties = securityProperties;
        this.objectMapper = objectMapper;
        this.rateLimiter = rateLimiter;
    }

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

        String clientKey = resolveClientKey(request);
        RateLimitDecision decision = rateLimiter.tryConsume(clientKey);
        if (decision.allowed()) {
            filterChain.doFilter(request, response);
            return;
        }

        // Registra apenas dados de correlação validados pelo servidor; caminhos
        // e endereços do cliente são controlados pelo usuário e não devem chegar
        // ao sink de logs.
        log.warn("Rate limit exceeded for auth endpoint (requestId={})", MDC.get(RequestIdFilter.MDC_KEY));
        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(decision.retryAfterSeconds()));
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
}
