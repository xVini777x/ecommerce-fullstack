package com.portfolio.ecommerce.security.token;

import com.portfolio.ecommerce.security.jwt.JwtProperties;
import com.portfolio.ecommerce.security.user.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;

/**
 * Implements opaque refresh tokens with rotation and reuse detection.
 *
 * <ul>
 *   <li>Tokens are 256-bit random values; only their SHA-256 hash is stored.</li>
 *   <li>Every refresh revokes the used token and issues a brand new one.</li>
 *   <li>Presenting an already revoked token is treated as theft: every active
 *       session of that user is revoked immediately.</li>
 * </ul>
 */
@Service
public class RefreshTokenService {

    private static final Logger log = LoggerFactory.getLogger(RefreshTokenService.class);
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final int TOKEN_BYTES = 32;

    private final RefreshTokenRepository refreshTokenRepository;
    private final JwtProperties jwtProperties;

    public RefreshTokenService(RefreshTokenRepository refreshTokenRepository, JwtProperties jwtProperties) {
        this.refreshTokenRepository = refreshTokenRepository;
        this.jwtProperties = jwtProperties;
    }

    @Transactional
    public String issue(User user) {
        return createToken(user, LocalDateTime.now());
    }

    /**
     * Rotates a refresh token. The transaction intentionally does not roll back
     * on {@link InvalidRefreshTokenException} so that the revoke-all side effect
     * of reuse detection is persisted.
     */
    @Transactional(noRollbackFor = InvalidRefreshTokenException.class)
    public Rotation rotate(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new InvalidRefreshTokenException("Missing refresh token");
        }

        LocalDateTime now = LocalDateTime.now();
        RefreshToken current = refreshTokenRepository.findByTokenHash(hash(rawToken))
                .orElseThrow(() -> new InvalidRefreshTokenException("Invalid refresh token"));

        if (current.isRevoked()) {
            revokeAllSessions(current.getUser().getId(), now);
            throw new InvalidRefreshTokenException("Refresh token has already been used");
        }

        if (current.isExpired(now)) {
            throw new InvalidRefreshTokenException("Refresh token has expired");
        }

        // Atomic compare-and-set: only one concurrent request can revoke this
        // token; a losing request is treated as reuse (possible theft).
        int revoked = refreshTokenRepository.revokeIfActive(current.getTokenHash(), now);
        if (revoked == 0) {
            revokeAllSessions(current.getUser().getId(), now);
            throw new InvalidRefreshTokenException("Refresh token has already been used");
        }

        current.setRevokedAt(now);
        User user = current.getUser();
        String newRawToken = createToken(user, now);
        return new Rotation(user, newRawToken);
    }

    private void revokeAllSessions(Long userId, LocalDateTime now) {
        int revokedSessions = refreshTokenRepository.revokeAllByUserId(userId, now);
        log.warn("Refresh token reuse detected for user id={}. Revoked {} active session(s).",
                userId, revokedSessions);
    }

    @Transactional
    public void revoke(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return;
        }
        refreshTokenRepository.findByTokenHash(hash(rawToken)).ifPresent(token -> {
            if (!token.isRevoked()) {
                token.setRevokedAt(LocalDateTime.now());
            }
        });
    }

    @Scheduled(cron = "${app.jwt.refresh-token-cleanup-cron:0 0 3 * * *}")
    @Transactional
    public void purgeExpiredTokens() {
        int removed = refreshTokenRepository.deleteByExpiresAtBefore(LocalDateTime.now());
        if (removed > 0) {
            log.info("Purged {} expired refresh token(s)", removed);
        }
    }

    private String createToken(User user, LocalDateTime now) {
        byte[] bytes = new byte[TOKEN_BYTES];
        SECURE_RANDOM.nextBytes(bytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);

        RefreshToken entity = new RefreshToken();
        entity.setUser(user);
        entity.setTokenHash(hash(rawToken));
        entity.setExpiresAt(now.plus(Duration.ofMillis(jwtProperties.refreshExpirationMs())));
        refreshTokenRepository.save(entity);
        return rawToken;
    }

    static String hash(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(rawToken.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm not available", ex);
        }
    }

    public record Rotation(User user, String refreshToken) {
    }
}
