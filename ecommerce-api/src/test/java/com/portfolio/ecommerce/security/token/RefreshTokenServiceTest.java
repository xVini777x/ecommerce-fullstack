package com.portfolio.ecommerce.security.token;

import com.portfolio.ecommerce.security.jwt.JwtProperties;
import com.portfolio.ecommerce.security.user.Role;
import com.portfolio.ecommerce.security.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RefreshTokenServiceTest {

    @Mock
    private RefreshTokenRepository refreshTokenRepository;

    private RefreshTokenService refreshTokenService;

    @BeforeEach
    void setUp() {
        JwtProperties properties = new JwtProperties(
                "test-secret-key-that-is-long-enough-for-hs256-signing-1234567890",
                900_000L, 604_800_000L, "ecommerce-api");
        refreshTokenService = new RefreshTokenService(refreshTokenRepository, properties);
    }

    @Test
    void issueStoresOnlyHashOfRandomOpaqueToken() {
        User user = user(1L);
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(invocation -> invocation.getArgument(0));

        String rawToken = refreshTokenService.issue(user);

        assertNotNull(rawToken);
        assertFalse(rawToken.isBlank());
        ArgumentCaptor<RefreshToken> captor = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokenRepository).save(captor.capture());
        RefreshToken saved = captor.getValue();
        assertSame(user, saved.getUser());
        assertNotEquals(rawToken, saved.getTokenHash());
        assertEquals(RefreshTokenService.hash(rawToken), saved.getTokenHash());
        assertEquals(64, saved.getTokenHash().length());
        assertTrue(saved.getExpiresAt().isAfter(LocalDateTime.now()));
        assertNull(saved.getRevokedAt());
    }

    @Test
    void rotateRevokesOldTokenAndIssuesNewOne() {
        User user = user(1L);
        RefreshToken current = token(user, "old-raw-token", LocalDateTime.now().plusDays(1), null);
        when(refreshTokenRepository.findByTokenHash(RefreshTokenService.hash("old-raw-token")))
                .thenReturn(Optional.of(current));
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(invocation -> invocation.getArgument(0));

        RefreshTokenService.Rotation rotation = refreshTokenService.rotate("old-raw-token");

        assertNotNull(current.getRevokedAt());
        assertNotNull(rotation.refreshToken());
        assertNotEquals("old-raw-token", rotation.refreshToken());
        assertSame(user, rotation.user());
        verify(refreshTokenRepository).save(any(RefreshToken.class));
    }

    @Test
    void reuseOfRevokedTokenRevokesAllSessionsAndFails() {
        User user = user(1L);
        RefreshToken current = token(user, "reused-raw-token", LocalDateTime.now().plusDays(1),
                LocalDateTime.now().minusMinutes(1));
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(current));

        assertThrows(InvalidRefreshTokenException.class, () -> refreshTokenService.rotate("reused-raw-token"));

        verify(refreshTokenRepository).revokeAllByUserId(eq(1L), any(LocalDateTime.class));
        verify(refreshTokenRepository, never()).save(any());
    }

    @Test
    void expiredTokenIsRejected() {
        User user = user(1L);
        RefreshToken current = token(user, "expired-raw-token", LocalDateTime.now().minusMinutes(1), null);
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(current));

        assertThrows(InvalidRefreshTokenException.class, () -> refreshTokenService.rotate("expired-raw-token"));

        verify(refreshTokenRepository, never()).save(any());
        verify(refreshTokenRepository, never()).revokeAllByUserId(anyLong(), any());
    }

    @Test
    void unknownTokenIsRejected() {
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.empty());

        assertThrows(InvalidRefreshTokenException.class, () -> refreshTokenService.rotate("unknown-token"));
    }

    private User user(Long id) {
        User user = new User();
        user.setId(id);
        user.setName("Test User");
        user.setEmail("user@example.com");
        user.setPassword("hash");
        user.setRole(Role.CUSTOMER);
        return user;
    }

    private RefreshToken token(User user, String rawToken, LocalDateTime expiresAt, LocalDateTime revokedAt) {
        RefreshToken token = new RefreshToken();
        token.setId(10L);
        token.setUser(user);
        token.setTokenHash(RefreshTokenService.hash(rawToken));
        token.setExpiresAt(expiresAt);
        token.setRevokedAt(revokedAt);
        return token;
    }
}
