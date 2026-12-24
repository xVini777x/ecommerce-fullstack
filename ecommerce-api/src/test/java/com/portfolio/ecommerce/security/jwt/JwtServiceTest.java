package com.portfolio.ecommerce.security.jwt;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.util.Base64;
import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JwtServiceTest {

    private static final String ISSUER = "ecommerce-api";

    private JwtService jwtService;
    private UserDetails userDetails;

    @BeforeEach
    void setUp() {
        JwtProperties properties = properties(null, null, null, null, 3_600_000L, ISSUER);
        jwtService = new JwtService(properties, new JwtKeyService(properties));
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
    void shouldGenerateMfaChallengeTokenThatIsNotAnAccessToken() {
        String token = jwtService.generateMfaToken(userDetails);

        assertTrue(jwtService.isMfaTokenValid(token));
        assertFalse(jwtService.isTokenValid(token, userDetails));
        assertFalse(jwtService.isMfaTokenValid(jwtService.generateToken(userDetails)));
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
        JwtProperties shortLived = properties(null, null, null, null, 5L, ISSUER);
        JwtService shortLivedService = new JwtService(shortLived, new JwtKeyService(shortLived));
        String token = shortLivedService.generateToken(userDetails);

        Thread.sleep(50L);

        assertFalse(shortLivedService.isTokenValid(token, userDetails));
    }

    @Test
    void shouldRejectMalformedToken() {
        assertFalse(jwtService.isTokenValid("not-a-valid-token", userDetails));
        assertFalse(jwtService.isTokenValid(null, userDetails));
        assertFalse(jwtService.isTokenValid("a".repeat(9000), userDetails));
    }

    @Test
    void shouldRejectUnsignedToken() {
        String header = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"alg\":\"none\"}".getBytes(StandardCharsets.UTF_8));
        String payload = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(("{\"iss\":\"" + ISSUER + "\",\"sub\":\"user@example.com\","
                        + "\"exp\":" + (System.currentTimeMillis() / 1000 + 3600) + "}")
                        .getBytes(StandardCharsets.UTF_8));
        String token = header + "." + payload + ".";

        assertFalse(jwtService.isTokenValid(token, userDetails));
    }

    @Test
    void shouldRejectTokenIssuedByAnotherIssuer() {
        JwtProperties other = properties(null, null, null, null, 3_600_000L, "another-service");
        JwtService otherService = new JwtService(other, new JwtKeyService(other));
        String token = otherService.generateToken(userDetails);

        assertFalse(jwtService.isTokenValid(token, userDetails));
    }

    @Test
    void shouldRejectTokenSignedByUnknownKey() {
        JwtProperties other = properties(null, "other-key", null, null, 3_600_000L, ISSUER);
        JwtService otherService = new JwtService(other, new JwtKeyService(other));
        String token = otherService.generateToken(userDetails);

        assertFalse(jwtService.isTokenValid(token, userDetails));
    }

    @Test
    void shouldAcceptTokenSignedByPreviousKeyDuringRotation() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        KeyPair previous = generator.generateKeyPair();
        String previousKeyPem = Base64.getEncoder().encodeToString(previous.getPrivate().getEncoded());

        JwtProperties properties = properties(null, "active", previousKeyPem, "previous", 3_600_000L, ISSUER);
        JwtService service = new JwtService(properties, new JwtKeyService(properties));

        JWSHeader header = new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("previous").build();
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .issuer(ISSUER)
                .subject("user@example.com")
                .claim("roles", List.of("ROLE_CUSTOMER"))
                .issueTime(new Date())
                .expirationTime(new Date(System.currentTimeMillis() + 3_600_000L))
                .build();
        SignedJWT jwt = new SignedJWT(header, claims);
        jwt.sign(new RSASSASigner(previous.getPrivate()));
        String token = jwt.serialize();

        assertTrue(service.isTokenValid(token, userDetails));
    }

    @Test
    void shouldRejectInvalidExpirationAtConfigurationTime() {
        assertThrows(IllegalArgumentException.class,
                () -> new JwtProperties(null, null, null, null, 0L, 604_800_000L, ISSUER));
    }

    private static JwtProperties properties(
            String privateKeyPem, String keyId, String previousPem, String previousKeyId,
            long expirationMs, String issuer) {
        return new JwtProperties(privateKeyPem, keyId, previousPem, previousKeyId,
                expirationMs, 604_800_000L, issuer);
    }
}
