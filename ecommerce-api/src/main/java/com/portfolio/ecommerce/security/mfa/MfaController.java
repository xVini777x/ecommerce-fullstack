package com.portfolio.ecommerce.security.mfa;

import com.portfolio.ecommerce.security.auth.AuthResult;
import com.portfolio.ecommerce.security.auth.RefreshTokenCookieService;
import com.portfolio.ecommerce.security.auth.dto.AuthResponse;
import com.portfolio.ecommerce.security.mfa.dto.MfaConfirmRequest;
import com.portfolio.ecommerce.security.mfa.dto.MfaDisableRequest;
import com.portfolio.ecommerce.security.mfa.dto.MfaEnrollResponse;
import com.portfolio.ecommerce.security.mfa.dto.MfaStatusResponse;
import com.portfolio.ecommerce.security.mfa.dto.MfaVerifyRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Endpoints de MFA (TOTP): cadastro e confirmação (somente ADMIN) e verificação
 * do segundo fator para concluir o login.
 */
@RestController
@RequestMapping("/api/v1/auth/mfa")
@RequiredArgsConstructor
@Tag(name = "MFA (TOTP)", description = "Second-factor authentication (TOTP) enrollment and verification")
public class MfaController {

    private final MfaService mfaService;
    private final RefreshTokenCookieService cookieService;

    @Operation(summary = "Start MFA enrollment: returns the base32 secret and otpauth:// URI")
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/enroll")
    public ResponseEntity<MfaEnrollResponse> enroll(@AuthenticationPrincipal UserDetails principal) {
        return ResponseEntity.ok(mfaService.enroll(principal.getUsername()));
    }

    @Operation(summary = "Confirm a TOTP code to enable MFA for the current admin")
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/confirm")
    public ResponseEntity<Void> confirm(
            @AuthenticationPrincipal UserDetails principal,
            @Valid @RequestBody MfaConfirmRequest request) {
        mfaService.confirm(principal.getUsername(), request.code());
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Report whether MFA is enabled for the current admin")
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/status")
    public ResponseEntity<MfaStatusResponse> status(@AuthenticationPrincipal UserDetails principal) {
        return ResponseEntity.ok(new MfaStatusResponse(mfaService.isMfaEnabled(principal.getUsername())));
    }

    @Operation(summary = "Disable MFA for the current admin (requires password and a fresh TOTP code)")
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/disable")
    public ResponseEntity<Void> disable(
            @AuthenticationPrincipal UserDetails principal,
            @Valid @RequestBody MfaDisableRequest request) {
        mfaService.disable(principal.getUsername(), request.password(), request.code());
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Complete login by presenting the MFA challenge token and a TOTP code")
    @SecurityRequirements
    @PostMapping("/verify")
    public ResponseEntity<AuthResponse> verify(@Valid @RequestBody MfaVerifyRequest request) {
        AuthResult result = mfaService.verifyMfa(request.mfaToken(), request.code());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookieService.create(result.refreshToken()).toString())
                .body(result.response());
    }
}
