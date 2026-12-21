package com.portfolio.ecommerce.security.jwt;

import org.springframework.stereotype.Service;

import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateCrtKey;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.RSAPublicKeySpec;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Mantém as chaves RSA usadas para assinar (RS256) e validar os access tokens,
 * além de expor o JWKS (conjunto de chaves públicas) para consumidores externos.
 *
 * <p>Suporta rotação de chaves: a chave ativa assina novos tokens; uma chave
 * anterior (opcional) permanece publicada e aceita para validação até que os
 * tokens por ela assinados expirem.</p>
 */
@Service
public class JwtKeyService {

    private final RsaSigningKey activeKey;
    private final RsaSigningKey previousKey;
    private final Map<String, RSAPublicKey> publicKeysByKid;

    public JwtKeyService(JwtProperties properties) {
        this.activeKey = loadOrGenerate(properties.privateKeyPem(), properties.keyId());
        this.previousKey = isBlank(properties.previousPrivateKeyPem())
                ? null
                : load(properties.previousPrivateKeyPem(), properties.previousKeyId());
        if (previousKey != null && previousKey.kid().equals(activeKey.kid())) {
            throw new IllegalArgumentException(
                    "app.jwt.key-id and app.jwt.previous-key-id must differ when a previous key is configured");
        }
        Map<String, RSAPublicKey> keys = new LinkedHashMap<>();
        keys.put(activeKey.kid(), activeKey.publicKey());
        if (previousKey != null) {
            keys.put(previousKey.kid(), previousKey.publicKey());
        }
        this.publicKeysByKid = Map.copyOf(keys);
    }

    public String activeKeyId() {
        return activeKey.kid();
    }

    public RSAPrivateKey activePrivateKey() {
        return activeKey.privateKey();
    }

    /**
     * Resolve a chave pública pelo {@code kid} do header do token; usada pelo
     * {@code keyLocator} do jjwt para validar tokens assinados pela chave ativa
     * ou por uma chave anterior (rotação).
     */
    public RSAPublicKey publicKey(String kid) {
        RSAPublicKey key = publicKeysByKid.get(kid);
        if (key == null) {
            throw new IllegalArgumentException("Unknown JWT key id: " + kid);
        }
        return key;
    }

    /** JWKS no formato esperado por clientes OAuth2/OIDC ({@code /.well-known/jwks.json}). */
    public Map<String, Object> jwkSet() {
        Map<String, Object> set = new LinkedHashMap<>();
        List<Map<String, Object>> keys = new ArrayList<>();
        keys.add(toJwk(activeKey));
        if (previousKey != null) {
            keys.add(toJwk(previousKey));
        }
        set.put("keys", keys);
        return set;
    }

    private static Map<String, Object> toJwk(RsaSigningKey key) {
        Map<String, Object> jwk = new LinkedHashMap<>();
        jwk.put("kty", "RSA");
        jwk.put("use", "sig");
        jwk.put("alg", "RS256");
        jwk.put("kid", key.kid());
        jwk.put("n", base64Url(key.publicKey().getModulus()));
        jwk.put("e", base64Url(key.publicKey().getPublicExponent()));
        return jwk;
    }

    private static String base64Url(java.math.BigInteger value) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(toUnsignedBytes(value));
    }

    private static byte[] toUnsignedBytes(java.math.BigInteger value) {
        byte[] bytes = value.toByteArray();
        if (bytes.length > 1 && bytes[0] == 0) {
            return java.util.Arrays.copyOfRange(bytes, 1, bytes.length);
        }
        return bytes;
    }

    private static RsaSigningKey loadOrGenerate(String pem, String kid) {
        return isBlank(pem) ? generate(kid) : load(pem, kid);
    }

    private static RsaSigningKey load(String pem, String kid) {
        RSAPrivateKey privateKey = parsePrivateKey(pem);
        RSAPublicKey publicKey = publicKeyOf(privateKey);
        return new RsaSigningKey(kid, privateKey, publicKey);
    }

    private static RsaSigningKey generate(String kid) {
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);
            KeyPair pair = generator.generateKeyPair();
            return new RsaSigningKey(kid, (RSAPrivateKey) pair.getPrivate(), (RSAPublicKey) pair.getPublic());
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to generate RSA keypair", ex);
        }
    }

    private static RSAPrivateKey parsePrivateKey(String value) {
        try {
            String normalized = value.trim();
            String base64 = normalized;
            if (normalized.contains("-----BEGIN")) {
                base64 = normalized
                        .replaceAll("-----(BEGIN|END)[^-]*-----", "")
                        .replaceAll("\\s", "");
            }
            byte[] der = Base64.getDecoder().decode(base64);
            return (RSAPrivateKey) KeyFactory.getInstance("RSA")
                    .generatePrivate(new PKCS8EncodedKeySpec(der));
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException(
                    "Invalid RSA private key: expected PKCS#8 PEM or Base64-encoded PKCS#8 DER", ex);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to parse RSA private key", ex);
        }
    }

    private static RSAPublicKey publicKeyOf(RSAPrivateKey privateKey) {
        try {
            RSAPrivateCrtKey crt = (RSAPrivateCrtKey) privateKey;
            return (RSAPublicKey) KeyFactory.getInstance("RSA")
                    .generatePublic(new RSAPublicKeySpec(crt.getModulus(), crt.getPublicExponent()));
        } catch (ClassCastException ex) {
            throw new IllegalArgumentException(
                    "Private key must expose CRT parameters (n, e, d, p, q, ...) to derive the public key", ex);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to derive public key from private key", ex);
        }
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private record RsaSigningKey(String kid, RSAPrivateKey privateKey, RSAPublicKey publicKey) {
    }
}
