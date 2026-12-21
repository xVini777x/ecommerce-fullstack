package com.portfolio.ecommerce.security.auth;

import com.portfolio.ecommerce.security.auth.dto.AuthResponse;
import com.portfolio.ecommerce.security.auth.dto.CsrfTokenResponse;
import com.portfolio.ecommerce.security.auth.dto.LoginRequest;
import com.portfolio.ecommerce.security.auth.dto.RegisterRequest;
import com.portfolio.ecommerce.security.mfa.dto.MfaRequiredResponse;
import com.portfolio.ecommerce.security.token.InvalidRefreshTokenException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
@Tag(name = "Authentication", description = "Registration, login, refresh token rotation and logout")
@SecurityRequirements
public class AuthController {

    private final AuthService authService;
    private final RefreshTokenCookieService cookieService;

    @Operation(summary = "Bootstrap the XSRF-TOKEN cookie and return the CSRF token for the SPA")
    @GetMapping("/csrf")
    public CsrfTokenResponse csrf(CsrfToken csrfToken) {
        // Reading the token forces the deferred token to be generated and the
        // readable XSRF-TOKEN cookie to be set on the response.
        return new CsrfTokenResponse(csrfToken.getToken(), csrfToken.getHeaderName());
    }

    @Operation(summary = "Register a new customer account")
    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        AuthResult result = authService.register(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .header(HttpHeaders.SET_COOKIE, cookieService.create(result.refreshToken()).toString())
                .body(result.response());
    }

    @Operation(summary = "Authenticate and obtain a short-lived JWT access token (or an MFA challenge)")
    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest request) {
        LoginResult result = authService.login(request);
        if (result.mfaRequired()) {
            return ResponseEntity.status(HttpStatus.ACCEPTED)
                    .body(new MfaRequiredResponse(true, result.mfaToken()));
        }
        AuthResult auth = result.auth();
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookieService.create(auth.refreshToken()).toString())
                .body(auth.response());
    }

    @Operation(summary = "Rotate the HttpOnly refresh token and issue a new access token")
    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refresh(
            @CookieValue(name = RefreshTokenCookieService.COOKIE_NAME, required = false) String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            throw new InvalidRefreshTokenException("Missing refresh token");
        }
        AuthResult result = authService.refresh(refreshToken);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookieService.create(result.refreshToken()).toString())
                .body(result.response());
    }

    @Operation(summary = "Revoke the refresh token and clear the session cookie")
    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @CookieValue(name = RefreshTokenCookieService.COOKIE_NAME, required = false) String refreshToken) {
        authService.logout(refreshToken);
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, cookieService.clear().toString())
                .build();
    }
}
