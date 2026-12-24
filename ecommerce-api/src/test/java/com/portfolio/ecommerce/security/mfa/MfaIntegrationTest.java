package com.portfolio.ecommerce.security.mfa;

import com.jayway.jsonpath.JsonPath;
import com.portfolio.ecommerce.security.audit.AuditLog;
import com.portfolio.ecommerce.security.audit.AuditLogRepository;
import com.portfolio.ecommerce.security.audit.AuditLogService;
import com.portfolio.ecommerce.security.user.Role;
import com.portfolio.ecommerce.security.user.User;
import com.portfolio.ecommerce.security.user.UserRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MfaIntegrationTest {

    private static final String PASSWORD = "Admin@123";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private AuditLogRepository auditLogRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    @Test
    void enrollConfirmLoginChallengeVerifyReplayAndAuditFlow() throws Exception {
        String email = createAdmin();
        CsrfToken csrf = fetchCsrfToken();

        // Login without MFA returns a full session.
        String accessToken = login(email, "200", csrf);

        mockMvc.perform(get("/api/v1/auth/mfa/status")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(false));

        // Start enrollment: secret is returned once and stored encrypted at rest.
        MvcResult enrollResult = mockMvc.perform(withCsrf(post("/api/v1/auth/mfa/enroll"), csrf)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.secret").isNotEmpty())
                .andExpect(jsonPath("$.otpauthUri").isNotEmpty())
                .andReturn();
        String secret = JsonPath.read(enrollResult.getResponse().getContentAsString(), "$.secret");

        User stored = userRepository.findByEmail(email).orElseThrow();
        assertNotNull(stored.getTotpSecret());
        assertTrue(stored.getTotpSecret().startsWith("enc:v1:"));
        assertNotEquals(secret, stored.getTotpSecret());
        assertFalse(stored.isMfaEnabled());

        // Confirm with the current code enables MFA and records the step.
        long enrollStep = currentStep();
        mockMvc.perform(withCsrf(post("/api/v1/auth/mfa/confirm"), csrf)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + code(secret, enrollStep) + "\"}"))
                .andExpect(status().isNoContent());

        stored = userRepository.findByEmail(email).orElseThrow();
        assertTrue(stored.isMfaEnabled());
        assertEquals(enrollStep, stored.getTotpLastUsedStep());

        // Login now returns 202 with a challenge instead of a session cookie.
        MvcResult loginChallenge = mockMvc.perform(withCsrf(post("/api/v1/auth/login"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginPayload(email)))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.mfaRequired").value(true))
                .andExpect(jsonPath("$.mfaToken").isNotEmpty())
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
                .andReturn();
        String mfaToken = JsonPath.read(loginChallenge.getResponse().getContentAsString(), "$.mfaToken");

        // Verify with the next time-step code completes login and sets the cookie.
        String verifyCode = code(secret, enrollStep + 1);
        MvcResult verifyResult = mockMvc.perform(withCsrf(post("/api/v1/auth/mfa/verify"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mfaToken\":\"" + mfaToken + "\",\"code\":\"" + verifyCode + "\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, org.hamcrest.Matchers.containsString("refresh_token=")))
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.role").value("ADMIN"))
                .andReturn();
        String verifiedToken = JsonPath.read(verifyResult.getResponse().getContentAsString(), "$.token");

        // The same code cannot be replayed for a new challenge.
        String replayToken = startMfaChallenge(email, csrf);
        mockMvc.perform(withCsrf(post("/api/v1/auth/mfa/verify"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mfaToken\":\"" + replayToken + "\",\"code\":\"" + verifyCode + "\"}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/auth/mfa/status")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + verifiedToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true));

        List<String> actions = auditLogRepository.findAll().stream()
                .filter(log -> log.getActorEmail().equals(email))
                .map(AuditLog::getAction)
                .toList();
        assertTrue(actions.contains(AuditLogService.MFA_ENROLL_REQUESTED));
        assertTrue(actions.contains(AuditLogService.MFA_ENABLED));
        assertTrue(actions.contains(AuditLogService.MFA_VERIFY_SUCCESS));
        assertTrue(actions.contains(AuditLogService.MFA_VERIFY_FAILURE));
    }

    @Test
    void disableRequiresPasswordAndFreshCodeThenRestoresPasswordOnlyLogin() throws Exception {
        String email = createAdmin();
        CsrfToken csrf = fetchCsrfToken();
        String accessToken = login(email, "200", csrf);

        String secret = enroll(email, accessToken, csrf);
        long enrollStep = currentStep();
        mockMvc.perform(withCsrf(post("/api/v1/auth/mfa/confirm"), csrf)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + code(secret, enrollStep) + "\"}"))
                .andExpect(status().isNoContent());

        String freshCode = code(secret, enrollStep + 1);
        mockMvc.perform(withCsrf(post("/api/v1/auth/mfa/disable"), csrf)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"WrongPass123\",\"code\":\"" + freshCode + "\"}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(withCsrf(post("/api/v1/auth/mfa/disable"), csrf)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"" + PASSWORD + "\",\"code\":\"" + freshCode + "\"}"))
                .andExpect(status().isNoContent());

        User stored = userRepository.findByEmail(email).orElseThrow();
        assertFalse(stored.isMfaEnabled());
        assertNull(stored.getTotpSecret());
        assertNull(stored.getTotpLastUsedStep());

        String token = login(email, "200", csrf);
        assertNotNull(token);

        List<String> actions = auditLogRepository.findAll().stream()
                .filter(log -> log.getActorEmail().equals(email))
                .map(AuditLog::getAction)
                .toList();
        assertTrue(actions.contains(AuditLogService.MFA_DISABLE_FAILURE));
        assertTrue(actions.contains(AuditLogService.MFA_DISABLED));
    }

    private String enroll(String email, String accessToken, CsrfToken csrf) throws Exception {
        MvcResult result = mockMvc.perform(withCsrf(post("/api/v1/auth/mfa/enroll"), csrf)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andReturn();
        return JsonPath.read(result.getResponse().getContentAsString(), "$.secret");
    }

    private String startMfaChallenge(String email, CsrfToken csrf) throws Exception {
        MvcResult result = mockMvc.perform(withCsrf(post("/api/v1/auth/login"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginPayload(email)))
                .andExpect(status().isAccepted())
                .andReturn();
        return JsonPath.read(result.getResponse().getContentAsString(), "$.mfaToken");
    }

    private String login(String email, String expectedStatus, CsrfToken csrf) throws Exception {
        MvcResult result = mockMvc.perform(withCsrf(post("/api/v1/auth/login"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginPayload(email)))
                .andExpect(status().is(Integer.parseInt(expectedStatus)))
                .andReturn();
        return JsonPath.read(result.getResponse().getContentAsString(), "$.token");
    }

    private String loginPayload(String email) {
        return "{\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\"}";
    }

    private String createAdmin() {
        String email = "mfa-" + UUID.randomUUID() + "@example.com";
        User user = new User();
        user.setName("MFA Admin");
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(PASSWORD));
        user.setRole(Role.ADMIN);
        userRepository.save(user);
        return email;
    }

    private long currentStep() {
        return System.currentTimeMillis() / 1000 / 30;
    }

    private String code(String secret, long step) {
        return TotpService.generate(TotpService.base32Decode(secret), step, 6);
    }

    private CsrfToken fetchCsrfToken() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn();
        Cookie cookie = result.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(cookie);
        String token = JsonPath.read(result.getResponse().getContentAsString(), "$.token");
        return new CsrfToken(token, cookie);
    }

    private MockHttpServletRequestBuilder withCsrf(MockHttpServletRequestBuilder builder, CsrfToken csrf) {
        return builder.cookie(csrf.cookie()).header("X-XSRF-TOKEN", csrf.value());
    }

    private record CsrfToken(String value, Cookie cookie) {
    }
}
