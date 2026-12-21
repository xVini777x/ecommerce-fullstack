package com.portfolio.ecommerce.security.jwt;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Expõe o JWKS (JSON Web Key Set) com as chaves públicas RS256, no caminho
 * padrão OAuth2/OIDC. Consumidores externos usam esse endpoint para validar a
 * assinatura dos access tokens emitidos pela API.
 */
@RestController
public class JwkSetController {

    private final JwtKeyService jwtKeyService;

    public JwkSetController(JwtKeyService jwtKeyService) {
        this.jwtKeyService = jwtKeyService;
    }

    @GetMapping("/.well-known/jwks.json")
    public Map<String, Object> jwks() {
        return jwtKeyService.jwkSet();
    }
}
