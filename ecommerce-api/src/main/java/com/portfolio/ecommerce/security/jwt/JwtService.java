package com.portfolio.ecommerce.security.jwt;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Header;
import io.jsonwebtoken.JwtBuilder;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Service;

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
 */
@Service
public class JwtService {

    private static final String MFA_PENDING_CLAIM = "mfa_pending";
    private static final long MFA_TOKEN_TTL_MS = 5 * 60 * 1000L;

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
        JwtBuilder builder = Jwts.builder()
                .setHeaderParam("kid", keyService.activeKeyId())
                .id(UUID.randomUUID().toString())
                .issuer(properties.issuer())
                .subject(userDetails.getUsername())
                .claim("roles", userDetails.getAuthorities().stream()
                        .map(GrantedAuthority::getAuthority)
                        .toList())
                .issuedAt(now)
                .expiration(expiration);
        extraClaims.forEach(builder::claim);
        return builder.signWith(keyService.activePrivateKey(), Jwts.SIG.RS256).compact();
    }

    public String extractUsername(String token) {
        return parseClaims(token).getSubject();
    }

    public boolean isTokenValid(String token, UserDetails userDetails) {
        try {
            Claims claims = parseClaims(token);
            return !Boolean.TRUE.equals(claims.get(MFA_PENDING_CLAIM))
                    && userDetails.getUsername().equals(claims.getSubject())
                    && claims.getExpiration().after(new Date());
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }

    /** Valida um token de desafio de MFA (assinatura, expiração e claim {@code mfa_pending}). */
    public boolean isMfaTokenValid(String token) {
        try {
            Claims claims = parseClaims(token);
            return Boolean.TRUE.equals(claims.get(MFA_PENDING_CLAIM))
                    && claims.getExpiration().after(new Date());
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }

    private Claims parseClaims(String token) {
        return Jwts.parser()
                .keyLocator(header -> keyService.publicKey(keyIdOf(header)))
                .requireIssuer(properties.issuer())
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    private static String keyIdOf(Header header) {
        Object kid = header.get("kid");
        return kid == null ? null : kid.toString();
    }
}
