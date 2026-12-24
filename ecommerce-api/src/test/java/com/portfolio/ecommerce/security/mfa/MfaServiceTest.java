package com.portfolio.ecommerce.security.mfa;

import com.portfolio.ecommerce.config.SecurityProperties;
import com.portfolio.ecommerce.common.exception.BusinessException;
import com.portfolio.ecommerce.security.CustomUserDetailsService;
import com.portfolio.ecommerce.security.audit.AuditLogService;
import com.portfolio.ecommerce.security.auth.AuthResult;
import com.portfolio.ecommerce.security.jwt.JwtService;
import com.portfolio.ecommerce.security.mfa.dto.MfaEnrollResponse;
import com.portfolio.ecommerce.security.token.RefreshTokenService;
import com.portfolio.ecommerce.security.user.Role;
import com.portfolio.ecommerce.security.user.User;
import com.portfolio.ecommerce.security.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Base64;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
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
class MfaServiceTest {

    private static final String EMAIL = "admin@example.com";
    private static final String KEY = Base64.getEncoder().encodeToString(new byte[32]);

    @Mock
    private UserRepository userRepository;
    @Mock
    private JwtService jwtService;
    @Mock
    private CustomUserDetailsService userDetailsService;
    @Mock
    private RefreshTokenService refreshTokenService;
    @Mock
    private AuditLogService auditLogService;
    @Mock
    private PasswordEncoder passwordEncoder;

    private TotpService totpService;
    private TotpSecretCipher cipher;
    private MfaService mfaService;

    @BeforeEach
    void setUp() {
        totpService = new TotpService();
        SecurityProperties properties = new SecurityProperties(
                false, List.of(), true, 20, false, false, KEY);
        cipher = new TotpSecretCipher(properties, new MockEnvironment());
        mfaService = new MfaService(userRepository, totpService, cipher, jwtService,
                userDetailsService, refreshTokenService, auditLogService, passwordEncoder);
    }

    @Test
    void enrollGeneratesSecretEncryptsItAtRestAndAudits() {
        User user = user(false, null);
        when(userRepository.findByEmail(EMAIL)).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        MfaEnrollResponse response = mfaService.enroll(EMAIL);

        assertTrue(response.otpauthUri().startsWith("otpauth://totp/"));
        assertTrue(response.otpauthUri().contains("secret=" + response.secret()));
        assertTrue(user.getTotpSecret().startsWith("enc:v1:"));
        assertNotEquals(response.secret(), user.getTotpSecret());
        assertEquals(response.secret(), cipher.decrypt(user.getTotpSecret()));
        verify(auditLogService).record(AuditLogService.MFA_ENROLL_REQUESTED, EMAIL, null);
    }

    @Test
    void enrollRejectsWhenMfaIsAlreadyEnabled() {
        when(userRepository.findByEmail(EMAIL)).thenReturn(Optional.of(user(true, cipher.encrypt("SECRET"))));

        assertThrows(BusinessException.class, () -> mfaService.enroll(EMAIL));
        verify(userRepository, never()).save(any());
    }

    @Test
    void confirmWithFreshCodeEnablesMfaAndPersistsLastStep() {
        User user = user(false, null);
        String secret = totpService.generateSecret();
        user.setTotpSecret(cipher.encrypt(secret));
        when(userRepository.findByEmail(EMAIL)).thenReturn(Optional.of(user));
        when(userRepository.advanceTotpStep(eq(1L), anyLong())).thenReturn(1);

        mfaService.confirm(EMAIL, currentCode(secret));

        assertTrue(user.isMfaEnabled());
        long step = user.getTotpLastUsedStep();
        assertTrue(step >= currentStep() - 1 && step <= currentStep() + 1);
        verify(userRepository).save(user);
        verify(auditLogService).record(AuditLogService.MFA_ENABLED, EMAIL, null);
    }

    @Test
    void confirmRejectsInvalidReplayedOrUnstartedEnrollment() {
        User unstarted = user(false, null);
        when(userRepository.findByEmail(EMAIL)).thenReturn(Optional.of(unstarted));
        assertThrows(BusinessException.class, () -> mfaService.confirm(EMAIL, "123456"));

        User user = user(false, null);
        String secret = totpService.generateSecret();
        user.setTotpSecret(cipher.encrypt(secret));
        when(userRepository.findByEmail(EMAIL)).thenReturn(Optional.of(user));
        assertThrows(MfaException.class, () -> mfaService.confirm(EMAIL, distantCode(secret)));

        when(userRepository.advanceTotpStep(eq(1L), anyLong())).thenReturn(0);
        assertThrows(MfaException.class, () -> mfaService.confirm(EMAIL, currentCode(secret)));
        assertFalse(user.isMfaEnabled());
    }

    @Test
    void verifyMfaIssuesTokensAndRecordsSuccess() {
        String secret = totpService.generateSecret();
        User user = user(true, cipher.encrypt(secret));
        when(jwtService.isMfaTokenValid("challenge")).thenReturn(true);
        when(jwtService.extractUsername("challenge")).thenReturn(EMAIL);
        when(userRepository.findByEmail(EMAIL)).thenReturn(Optional.of(user));
        when(userRepository.advanceTotpStep(eq(1L), anyLong())).thenReturn(1);
        UserDetails details = UserDetails(EMAIL);
        when(userDetailsService.loadUserByUsername(EMAIL)).thenReturn(details);
        when(refreshTokenService.issue(user)).thenReturn("refresh-token");
        when(jwtService.generateToken(details)).thenReturn("access-token");

        AuthResult result = mfaService.verifyMfa("challenge", currentCode(secret));

        assertEquals("access-token", result.response().token());
        assertEquals("refresh-token", result.refreshToken());
        assertEquals(EMAIL, result.response().email());
        verify(auditLogService).record(AuditLogService.MFA_VERIFY_SUCCESS, EMAIL, null);
    }

    @Test
    void verifyMfaRejectsInvalidChallengeDisabledAccountWrongOrReplayedCode() {
        when(jwtService.isMfaTokenValid("expired")).thenReturn(false);
        assertThrows(MfaException.class, () -> mfaService.verifyMfa("expired", "123456"));

        when(jwtService.isMfaTokenValid("challenge")).thenReturn(true);
        when(jwtService.extractUsername("challenge")).thenReturn(EMAIL);

        when(userRepository.findByEmail(EMAIL)).thenReturn(Optional.of(user(false, null)));
        assertThrows(BusinessException.class, () -> mfaService.verifyMfa("challenge", "123456"));

        String secret = totpService.generateSecret();
        User user = user(true, cipher.encrypt(secret));
        when(userRepository.findByEmail(EMAIL)).thenReturn(Optional.of(user));

        assertThrows(MfaException.class, () -> mfaService.verifyMfa("challenge", distantCode(secret)));
        verify(auditLogService).record(eq(AuditLogService.MFA_VERIFY_FAILURE), eq(EMAIL), anyString());

        when(userRepository.advanceTotpStep(eq(1L), anyLong())).thenReturn(0);
        assertThrows(MfaException.class, () -> mfaService.verifyMfa("challenge", currentCode(secret)));
        verify(refreshTokenService, never()).issue(any());
    }

    @Test
    void disableRequiresValidPasswordAndFreshCode() {
        String secret = totpService.generateSecret();
        User user = user(true, cipher.encrypt(secret));
        when(userRepository.findByEmail(EMAIL)).thenReturn(Optional.of(user));

        when(passwordEncoder.matches("wrong", "hash")).thenReturn(false);
        assertThrows(MfaException.class, () -> mfaService.disable(EMAIL, "wrong", currentCode(secret)));
        verify(auditLogService).record(AuditLogService.MFA_DISABLE_FAILURE, EMAIL, "invalid password");

        when(passwordEncoder.matches("correct", "hash")).thenReturn(true);
        assertThrows(MfaException.class, () -> mfaService.disable(EMAIL, "correct", distantCode(secret)));

        when(userRepository.advanceTotpStep(eq(1L), anyLong())).thenReturn(1);
        mfaService.disable(EMAIL, "correct", currentCode(secret));

        assertFalse(user.isMfaEnabled());
        assertNull(user.getTotpSecret());
        assertNull(user.getTotpLastUsedStep());
        verify(auditLogService).record(AuditLogService.MFA_DISABLED, EMAIL, null);
    }

    @Test
    void disableRejectsWhenMfaIsNotEnabled() {
        when(userRepository.findByEmail(EMAIL)).thenReturn(Optional.of(user(false, null)));

        assertThrows(BusinessException.class, () -> mfaService.disable(EMAIL, "correct", "123456"));
    }

    @Test
    void isMfaEnabledReflectsStoredFlag() {
        when(userRepository.findByEmail(EMAIL)).thenReturn(Optional.of(user(true, cipher.encrypt("S"))));
        assertTrue(mfaService.isMfaEnabled(EMAIL));

        when(userRepository.findByEmail(EMAIL)).thenReturn(Optional.of(user(false, null)));
        assertFalse(mfaService.isMfaEnabled(EMAIL));
    }

    private User user(boolean mfaEnabled, String encryptedSecret) {
        User user = new User();
        user.setId(1L);
        user.setName("Admin");
        user.setEmail(EMAIL);
        user.setPassword("hash");
        user.setRole(Role.ADMIN);
        user.setMfaEnabled(mfaEnabled);
        user.setTotpSecret(encryptedSecret);
        return user;
    }

    private long currentStep() {
        return System.currentTimeMillis() / 1000 / 30;
    }

    private String currentCode(String secret) {
        return TotpService.generate(TotpService.base32Decode(secret), currentStep(), 6);
    }

    private String distantCode(String secret) {
        return TotpService.generate(TotpService.base32Decode(secret), currentStep() + 10, 6);
    }

    private UserDetails UserDetails(String email) {
        return org.springframework.security.core.userdetails.User.withUsername(email)
                .password("hash")
                .roles("ADMIN")
                .build();
    }
}
