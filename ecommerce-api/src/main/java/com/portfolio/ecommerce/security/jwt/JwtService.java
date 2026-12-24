package com.portfolio.ecommerce.security.jwt;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.crypto.RSASSAVerifier;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Service;

import java.text.ParseException;
import java.util.Date;
import java.util.Map;
import java.util.UUID;

/**
 * Emite e valida os access tokens (JWT) de curta duração.
 *
 * <p>Os tokens são assinados com RS256 usando a chave ativa de {@link JwtKeyService},
 * carregam um {@code kid} no header (para rotação de chaves), um issuer e um
 * {@code jti} único, e são validados por assinatura e issuer. Tokens com a claim
 * {@code mfa_pending} são tokens de desafio de MFA e não funcionam como access token.</p>
 *
 * <p>Somente JWS assinados com RS256 são aceitos: JWE (inclusive comprimidos) e
 * algoritmos diferentes são rejeitados antes da verificação criptográfica.</p>
 */
@Service
public class JwtService {

    private static final String MFA_PENDING_CLAIM = "mfa_pending";
    private static final long MFA_TOKEN_TTL_MS = 5 * 60 * 1000L;
    private static final int MAX_TOKEN_LENGTH = 8192;

    private final JwtProperties properties;
    private final JwtKeyService keyService;

    public JwtService(JwtProperties properties, JwtKeyService keyService) {
        this.properties = properties;
        this.keyService = keyService;
    }

    public String generateToken(UserDetails userDetails) {
        return generateToken(userDetails, properties.expirationMs(), Map.of());
    }

    /** Token de desafio de MFA: curto (5 min) e marcado com {@code mfa_pending}. */
    public String generateMfaToken(UserDetails userDetails) {
        return generateToken(userDetails, MFA_TOKEN_TTL_MS, Map.of(MFA_PENDING_CLAIM, true));
    }

    private String generateToken(UserDetails userDetails, long ttlMs, Map<String, Object> extraClaims) {
        Date now = new Date();
        Date expiration = new Date(now.getTime() + ttlMs);
        JWTClaimsSet.Builder claims = new JWTClaimsSet.Builder()
                .jwtID(UUID.randomUUID().toString())
                .issuer(properties.issuer())
                .subject(userDetails.getUsername())
                .claim("roles", userDetails.getAuthorities().stream()
                        .map(GrantedAuthority::getAuthority)
                        .toList())
                .issueTime(now)
                .expirationTime(expiration);
        extraClaims.forEach(claims::claim);

        JWSHeader header = new JWSHeader.Builder(JWSAlgorithm.RS256)
                .keyID(keyService.activeKeyId())
                .build();
        SignedJWT jwt = new SignedJWT(header, claims.build());
        try {
            jwt.sign(new RSASSASigner(keyService.activePrivateKey()));
        } catch (JOSEException ex) {
            throw new IllegalStateException("Failed to sign access token", ex);
        }
        return jwt.serialize();
    }

    public String extractUsername(String token) {
        return parseClaims(token).getSubject();
    }

    public boolean isTokenValid(String token, UserDetails userDetails) {
        try {
            JWTClaimsSet claims = parseClaims(token);
            return !Boolean.TRUE.equals(claims.getClaim(MFA_PENDING_CLAIM))
                    && userDetails.getUsername().equals(claims.getSubject());
        } catch (InvalidTokenException ex) {
            return false;
        }
    }

    /** Valida um token de desafio de MFA (assinatura, expiração e claim {@code mfa_pending}). */
    public boolean isMfaTokenValid(String token) {
        try {
            JWTClaimsSet claims = parseClaims(token);
            return Boolean.TRUE.equals(claims.getClaim(MFA_PENDING_CLAIM));
        } catch (InvalidTokenException ex) {
            return false;
        }
    }

    private JWTClaimsSet parseClaims(String token) {
        if (token == null || token.length() > MAX_TOKEN_LENGTH) {
            throw new InvalidTokenException("Invalid JWT");
        }
        try {
            SignedJWT signedJwt = SignedJWT.parse(token);
            JWSHeader header = signedJwt.getHeader();
            if (!JWSAlgorithm.RS256.equals(header.getAlgorithm())) {
                throw new InvalidTokenException("Unsupported JWT algorithm");
            }
            String kid = header.getKeyID();
            if (kid == null || kid.isBlank()) {
                throw new InvalidTokenException("Missing JWT key id");
            }
            if (!signedJwt.verify(new RSASSAVerifier(keyService.publicKey(kid)))) {
                throw new InvalidTokenException("Invalid JWT signature");
            }
            JWTClaimsSet claims = signedJwt.getJWTClaimsSet();
            if (!properties.issuer().equals(claims.getIssuer())) {
                throw new InvalidTokenException("Invalid JWT issuer");
            }
            Date expiration = claims.getExpirationTime();
            if (expiration == null || !expiration.after(new Date())) {
                throw new InvalidTokenException("Expired JWT");
            }
            return claims;
        } catch (ParseException | JOSEException | IllegalArgumentException ex) {
            throw new InvalidTokenException("Invalid JWT", ex);
        }
    }

    /** Token inválido, expirado, com issuer/chave desconhecidos ou algoritmo não suportado. */
    static final class InvalidTokenException extends RuntimeException {
        private static final long serialVersionUID = 1L;

        InvalidTokenException(String message) {
            super(message);
        }

        InvalidTokenException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
