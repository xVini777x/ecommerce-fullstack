package com.portfolio.ecommerce.security.jwt;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JwtServiceTest {

    private static final String SECRET = "test-secret-key-that-is-long-enough-for-hs256-signing-1234567890";

    private JwtService jwtService;
    private UserDetails userDetails;

    @BeforeEach
    void setUp() {
        JwtProperties properties = new JwtProperties(
                SECRET, 3_600_000L, 604_800_000L, "ecommerce-api");
        jwtService = new JwtService(properties);
        userDetails = User.withUsername("user@example.com")
                .password("secret")
                .roles("CUSTOMER")
                .build();
    }

    @Test
    void shouldGenerateAndValidateToken() {
        String token = jwtService.generateToken(userDetails);

        assertNotNull(token);
        assertEquals("user@example.com", jwtService.extractUsername(token));
        assertTrue(jwtService.isTokenValid(token, userDetails));
    }

    @Test
    void shouldRejectTokenForAnotherUser() {
        String token = jwtService.generateToken(userDetails);
        UserDetails anotherUser = User.withUsername("other@example.com")
                .password("secret")
                .roles("CUSTOMER")
                .build();

        assertFalse(jwtService.isTokenValid(token, anotherUser));
    }

    @Test
    void shouldRejectExpiredToken() throws InterruptedException {
        JwtProperties shortLivedProperties = new JwtProperties(
                SECRET, 5L, 604_800_000L, "ecommerce-api");
        JwtService shortLivedJwtService = new JwtService(shortLivedProperties);
        String token = shortLivedJwtService.generateToken(userDetails);

        Thread.sleep(50L);

        assertFalse(shortLivedJwtService.isTokenValid(token, userDetails));
    }

    @Test
    void shouldRejectExpiredConfiguredExpiration() {
        assertThrows(IllegalArgumentException.class,
                () -> new JwtProperties(SECRET, 0L, 604_800_000L, "ecommerce-api"));
    }

    @Test
    void shouldRejectMalformedToken() {
        assertFalse(jwtService.isTokenValid("not-a-valid-token", userDetails));
    }

    @Test
    void shouldRejectTokenIssuedByAnotherIssuer() {
        JwtService otherIssuerService = new JwtService(
                new JwtProperties(SECRET, 3_600_000L, 604_800_000L, "another-service"));
        String token = otherIssuerService.generateToken(userDetails);

        assertFalse(jwtService.isTokenValid(token, userDetails));
    }

    @Test
    void shouldRejectWeakSigningSecretAtConfigurationTime() {
        assertThrows(IllegalArgumentException.class,
                () -> new JwtProperties("too-short", 3_600_000L, 604_800_000L, "ecommerce-api"));
    }
}
