package com.portfolio.ecommerce.security.mfa;

import com.portfolio.ecommerce.common.exception.BusinessException;
import com.portfolio.ecommerce.common.exception.ResourceNotFoundException;
import com.portfolio.ecommerce.security.CustomUserDetailsService;
import com.portfolio.ecommerce.security.audit.AuditLogService;
import com.portfolio.ecommerce.security.auth.AuthResult;
import com.portfolio.ecommerce.security.auth.dto.AuthResponse;
import com.portfolio.ecommerce.security.jwt.JwtService;
import com.portfolio.ecommerce.security.mfa.dto.MfaEnrollResponse;
import com.portfolio.ecommerce.security.token.RefreshTokenService;
import com.portfolio.ecommerce.security.user.User;
import com.portfolio.ecommerce.security.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Orquestra o fluxo de MFA (TOTP) para administradores: cadastro (enroll),
 * confirmação (confirm), desativação (disable) e verificação do segundo fator
 * no login.
 *
 * <p>O segredo TOTP é cifrado em repouso ({@link TotpSecretCipher}) e cada
 * time-step aceito é persistido em {@code users.totp_last_used_step}, de modo
 * que o mesmo código não pode ser reutilizado (anti-replay) mesmo com duas
 * requisições concorrentes.</p>
 */
@Service
@RequiredArgsConstructor
public class MfaService {

    private final UserRepository userRepository;
    private final TotpService totpService;
    private final TotpSecretCipher totpSecretCipher;
    private final JwtService jwtService;
    private final CustomUserDetailsService userDetailsService;
    private final RefreshTokenService refreshTokenService;
    private final AuditLogService auditLogService;
    private final PasswordEncoder passwordEncoder;

    @Transactional
    public MfaEnrollResponse enroll(String email) {
        User user = requireUser(email);
        if (user.isMfaEnabled()) {
            throw new BusinessException("MFA is already enabled");
        }
        String secret = totpService.generateSecret();
        user.setTotpSecret(totpSecretCipher.encrypt(secret));
        user.setTotpLastUsedStep(null);
        userRepository.save(user);
        auditLogService.record(AuditLogService.MFA_ENROLL_REQUESTED, email, null);
        return new MfaEnrollResponse(secret, totpService.otpauthUri(secret, email));
    }

    @Transactional
    public void confirm(String email, String code) {
        User user = requireUser(email);
        if (user.getTotpSecret() == null) {
            throw new BusinessException("MFA enrollment has not been started");
        }
        if (user.isMfaEnabled()) {
            throw new BusinessException("MFA is already enabled");
        }
        Long step = totpService.verifyStep(decryptSecret(user), code);
        if (step == null) {
            throw new MfaException("Invalid TOTP code");
        }
        if (userRepository.advanceTotpStep(user.getId(), step) == 0) {
            throw new MfaException("Invalid TOTP code");
        }
        user.setMfaEnabled(true);
        user.setTotpLastUsedStep(step);
        userRepository.save(user);
        auditLogService.record(AuditLogService.MFA_ENABLED, email, null);
    }

    @Transactional
    public AuthResult verifyMfa(String mfaToken, String code) {
        if (!jwtService.isMfaTokenValid(mfaToken)) {
            throw new MfaException("Invalid or expired MFA challenge");
        }
        String email = jwtService.extractUsername(mfaToken);
        User user = requireUser(email);
        if (!user.isMfaEnabled() || user.getTotpSecret() == null) {
            throw new BusinessException("MFA is not enabled for this account");
        }
        Long step = totpService.verifyStep(decryptSecret(user), code);
        if (step == null || userRepository.advanceTotpStep(user.getId(), step) == 0) {
            auditLogService.record(AuditLogService.MFA_VERIFY_FAILURE, email, "invalid or replayed code");
            throw new MfaException("Invalid TOTP code");
        }
        user.setTotpLastUsedStep(step);
        auditLogService.record(AuditLogService.MFA_VERIFY_SUCCESS, email, null);

        UserDetails userDetails = userDetailsService.loadUserByUsername(email);
        String refreshToken = refreshTokenService.issue(user);
        String accessToken = jwtService.generateToken(userDetails);
        AuthResponse response = new AuthResponse(
                accessToken, "Bearer", user.getEmail(), user.getName(), user.getRole().name());
        return new AuthResult(response, refreshToken);
    }

    @Transactional
    public void disable(String email, String password, String code) {
        User user = requireUser(email);
        if (!user.isMfaEnabled() || user.getTotpSecret() == null) {
            throw new BusinessException("MFA is not enabled for this account");
        }
        if (!passwordEncoder.matches(password, user.getPassword())) {
            auditLogService.record(AuditLogService.MFA_DISABLE_FAILURE, email, "invalid password");
            throw new MfaException("Invalid password or TOTP code");
        }
        Long step = totpService.verifyStep(decryptSecret(user), code);
        if (step == null || userRepository.advanceTotpStep(user.getId(), step) == 0) {
            auditLogService.record(AuditLogService.MFA_DISABLE_FAILURE, email, "invalid or replayed code");
            throw new MfaException("Invalid password or TOTP code");
        }
        user.setMfaEnabled(false);
        user.setTotpSecret(null);
        user.setTotpLastUsedStep(null);
        userRepository.save(user);
        auditLogService.record(AuditLogService.MFA_DISABLED, email, null);
    }

    @Transactional(readOnly = true)
    public boolean isMfaEnabled(String email) {
        return requireUser(email).isMfaEnabled();
    }

    private String decryptSecret(User user) {
        return totpSecretCipher.decrypt(user.getTotpSecret());
    }

    private User requireUser(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }
}
