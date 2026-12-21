package com.portfolio.ecommerce.security.auth;

import com.portfolio.ecommerce.common.exception.DuplicateResourceException;
import com.portfolio.ecommerce.common.exception.ResourceNotFoundException;
import com.portfolio.ecommerce.security.CustomUserDetailsService;
import com.portfolio.ecommerce.security.audit.AuditLogService;
import com.portfolio.ecommerce.security.auth.dto.AuthResponse;
import com.portfolio.ecommerce.security.auth.dto.LoginRequest;
import com.portfolio.ecommerce.security.auth.dto.RegisterRequest;
import com.portfolio.ecommerce.security.jwt.JwtService;
import com.portfolio.ecommerce.security.token.RefreshTokenService;
import com.portfolio.ecommerce.security.user.Role;
import com.portfolio.ecommerce.security.user.User;
import com.portfolio.ecommerce.security.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final CustomUserDetailsService userDetailsService;
    private final RefreshTokenService refreshTokenService;
    private final AuditLogService auditLogService;

    @Transactional
    public AuthResult register(RegisterRequest request) {
        String email = request.email().trim().toLowerCase();
        if (userRepository.existsByEmail(email)) {
            throw new DuplicateResourceException("Email already registered");
        }

        User user = new User();
        user.setName(request.name().trim());
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(request.password()));
        user.setRole(Role.CUSTOMER);
        userRepository.save(user);

        UserDetails userDetails = userDetailsService.loadUserByUsername(email);
        String refreshToken = refreshTokenService.issue(user);
        return buildResult(user, userDetails, refreshToken);
    }

    @Transactional
    public LoginResult login(LoginRequest request) {
        String email = request.email().trim().toLowerCase();
        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(email, request.password()));
        } catch (AuthenticationException ex) {
            auditLogService.record(AuditLogService.LOGIN_FAILURE, email, "invalid credentials");
            throw ex;
        }

        UserDetails userDetails = (UserDetails) authentication.getPrincipal();
        User user = userRepository.findByEmail(userDetails.getUsername())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        if (user.isMfaEnabled()) {
            auditLogService.record(AuditLogService.LOGIN_SUCCESS, email, "MFA required");
            return LoginResult.mfaRequired(jwtService.generateMfaToken(userDetails));
        }

        auditLogService.record(AuditLogService.LOGIN_SUCCESS, email, null);
        String refreshToken = refreshTokenService.issue(user);
        return LoginResult.complete(buildResult(user, userDetails, refreshToken));
    }

    /**
     * Rotates the refresh token and issues a new short-lived access token.
     * Intentionally not wrapped in an outer transaction so the rotation /
     * reuse-detection side effects are committed even when an invalid token
     * exception is raised.
     */
    public AuthResult refresh(String rawRefreshToken) {
        RefreshTokenService.Rotation rotation = refreshTokenService.rotate(rawRefreshToken);
        User user = rotation.user();
        auditLogService.record(AuditLogService.TOKEN_REFRESH, user.getEmail(), null);
        UserDetails userDetails = userDetailsService.loadUserByUsername(user.getEmail());
        return buildResult(user, userDetails, rotation.refreshToken());
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        refreshTokenService.revoke(rawRefreshToken);
    }

    private AuthResult buildResult(User user, UserDetails userDetails, String rawRefreshToken) {
        String accessToken = jwtService.generateToken(userDetails);
        AuthResponse response = new AuthResponse(
                accessToken, "Bearer", user.getEmail(), user.getName(), user.getRole().name());
        return new AuthResult(response, rawRefreshToken);
    }
}
