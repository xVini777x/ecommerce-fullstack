package com.portfolio.ecommerce;

import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.emptyOrNullString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SecurityIntegrationTest {

    private static final Pattern COOKIE_VALUE = Pattern.compile("refresh_token=([^;]+)");

    @Autowired
    private MockMvc mockMvc;

    @Test
    void protectedEndpointWithoutTokenReturnsJson401WithSecurityHeaders() throws Exception {
        mockMvc.perform(get("/api/v1/cart"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.message").value("Authentication is required to access this resource"))
                .andExpect(jsonPath("$.requestId", not(emptyOrNullString())))
                .andExpect(header().exists("X-Request-Id"))
                .andExpect(header().string("Content-Security-Policy", containsString("default-src 'none'")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"));
    }

    @Test
    void invalidJwtIsRejectedOnProtectedEndpoint() throws Exception {
        mockMvc.perform(get("/api/v1/cart")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer invalid.jwt.value"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void publicCatalogWorksAndPropagatesSafeRequestId() throws Exception {
        mockMvc.perform(get("/api/v1/products")
                        .header("X-Request-Id", "portfolio-req-0001")
                        .param("size", "5"))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Request-Id", "portfolio-req-0001"))
                .andExpect(header().string("Content-Security-Policy", containsString("default-src 'none'")))
                .andExpect(jsonPath("$.content").isArray());
    }

    @Test
    void corsAllowsConfiguredOriginOnly() throws Exception {
        mockMvc.perform(get("/api/v1/products")
                        .header(HttpHeaders.ORIGIN, "http://localhost:4200"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:4200"))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true"));

        mockMvc.perform(get("/api/v1/products")
                        .header(HttpHeaders.ORIGIN, "https://evil.example"))
                .andExpect(status().isForbidden());
    }

    @Test
    void customerCannotAccessAdminEndpoints() throws Exception {
        RegisteredUser user = register(uniqueEmail(), "Password123");

        mockMvc.perform(get("/api/v1/products/stats")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + user.accessToken()))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.message").value("You do not have permission to perform this action"));

        String productPayload = """
                {"name":"Blocked Product","description":"should not be created","sku":"SKU-BLOCKED",
                 "price":10.00,"stockQuantity":1,"categoryId":1}
                """;
        CsrfToken csrf = fetchCsrfToken();
        mockMvc.perform(withCsrf(post("/api/v1/products"), csrf)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + user.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(productPayload))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));
    }

    @Test
    void csrfEndpointBootstrapsReadableStrictCookie() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("XSRF-TOKEN=")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Path=/")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, not(containsString("HttpOnly"))))
                .andExpect(jsonPath("$.token", not(emptyOrNullString())))
                .andExpect(jsonPath("$.headerName").value("X-XSRF-TOKEN"))
                .andReturn();

        Cookie cookie = result.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(cookie);
        String token = JsonPath.read(result.getResponse().getContentAsString(), "$.token");
        assertEquals(cookie.getValue(), token);
        assertEquals("Strict", cookie.getAttribute("SameSite"));
        assertFalse(cookie.isHttpOnly());
    }

    @Test
    void authenticatedRequestDoesNotRotateCsrfTokenCookie() throws Exception {
        RegisteredUser user = register(uniqueEmail(), "Password123");
        CsrfToken csrf = fetchCsrfToken();

        MvcResult cartResult = mockMvc.perform(get("/api/v1/cart")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + user.accessToken())
                        .cookie(csrf.cookie()))
                .andExpect(status().isOk())
                .andReturn();

        assertNull(
                cartResult.getResponse().getHeader(HttpHeaders.SET_COOKIE),
                "Stateless JWT requests must not clear the XSRF-TOKEN cookie");

        // The same token must remain valid for subsequent state-changing requests.
        mockMvc.perform(withCsrf(post("/api/v1/auth/logout"), csrf)
                        .cookie(new Cookie("refresh_token", user.refreshToken())))
                .andExpect(status().isNoContent());
    }

    @Test
    void stateChangingRequestWithoutCsrfTokenIsRejected() throws Exception {
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"customer@ecommerce.com\",\"password\":\"Customer@123\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void stateChangingRequestWithMismatchedCsrfTokenIsRejected() throws Exception {
        CsrfToken csrf = fetchCsrfToken();

        mockMvc.perform(post("/api/v1/auth/logout")
                        .cookie(new Cookie("XSRF-TOKEN", "another-token-value"))
                        .header("X-XSRF-TOKEN", csrf.value()))
                .andExpect(status().isForbidden());
    }

    @Test
    void registerIssuesHardenedRefreshCookieAndRefreshRotatesToken() throws Exception {
        RegisteredUser user = register(uniqueEmail(), "Password123");
        CsrfToken csrf = fetchCsrfToken();

        MvcResult refreshResult = mockMvc.perform(withCsrf(post("/api/v1/auth/refresh"), csrf)
                        .cookie(new Cookie("refresh_token", user.refreshToken())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", not(emptyOrNullString())))
                .andReturn();

        String setCookie = refreshResult.getResponse().getHeader(HttpHeaders.SET_COOKIE);
        assertNotNull(setCookie);
        assertTrue(setCookie.contains("HttpOnly"));
        assertTrue(setCookie.contains("SameSite=Strict"));
        assertTrue(setCookie.contains("Path=/api/v1/auth"));
        String rotated = extractCookieValue(setCookie);
        assertNotEquals(user.refreshToken(), rotated);

        // Reusing the already-rotated token must fail and revoke every active session.
        mockMvc.perform(withCsrf(post("/api/v1/auth/refresh"), csrf)
                        .cookie(new Cookie("refresh_token", user.refreshToken())))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));

        mockMvc.perform(withCsrf(post("/api/v1/auth/refresh"), csrf)
                        .cookie(new Cookie("refresh_token", rotated)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void refreshWithoutCookieReturns401Json() throws Exception {
        CsrfToken csrf = fetchCsrfToken();
        mockMvc.perform(withCsrf(post("/api/v1/auth/refresh"), csrf))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.message").value("Missing refresh token"));
    }

    @Test
    void logoutRevokesRefreshTokenAndClearsCookie() throws Exception {
        RegisteredUser user = register(uniqueEmail(), "Password123");
        CsrfToken csrf = fetchCsrfToken();

        MvcResult logoutResult = mockMvc.perform(withCsrf(post("/api/v1/auth/logout"), csrf)
                        .cookie(new Cookie("refresh_token", user.refreshToken())))
                .andExpect(status().isNoContent())
                .andReturn();

        String setCookie = logoutResult.getResponse().getHeader(HttpHeaders.SET_COOKIE);
        assertNotNull(setCookie);
        assertTrue(setCookie.contains("Max-Age=0"));

        mockMvc.perform(withCsrf(post("/api/v1/auth/refresh"), csrf)
                        .cookie(new Cookie("refresh_token", user.refreshToken())))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void loginReturnsGenericErrorForInvalidCredentialsAndSetsCookieOnSuccess() throws Exception {
        CsrfToken csrf = fetchCsrfToken();
        mockMvc.perform(withCsrf(post("/api/v1/auth/login"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"customer@ecommerce.com\",\"password\":\"WrongPass123\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Invalid email or password"));

        mockMvc.perform(withCsrf(post("/api/v1/auth/login"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"customer@ecommerce.com\",\"password\":\"Customer@123\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("refresh_token=")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("HttpOnly")))
                .andExpect(jsonPath("$.role").value("CUSTOMER"));
    }

    @Test
    void registerRejectsWeakPassword() throws Exception {
        String payload = """
                {"name":"Weak Password","email":"%s","password":"abcdefgh"}
                """.formatted(uniqueEmail());
        CsrfToken csrf = fetchCsrfToken();

        mockMvc.perform(withCsrf(post("/api/v1/auth/register"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.fieldErrors.password").exists());
    }

    @Test
    void sortingByUnknownPropertyReturnsBadRequest() throws Exception {
        mockMvc.perform(get("/api/v1/products").param("sort", "doesNotExist,asc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
    }

    private RegisteredUser register(String email, String password) throws Exception {
        String payload = """
                {"name":"Security Test","email":"%s","password":"%s"}
                """.formatted(email, password);
        CsrfToken csrf = fetchCsrfToken();

        MvcResult result = mockMvc.perform(withCsrf(post("/api/v1/auth/register"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token", not(emptyOrNullString())))
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andReturn();

        String setCookie = result.getResponse().getHeader(HttpHeaders.SET_COOKIE);
        assertNotNull(setCookie);
        assertTrue(setCookie.contains("HttpOnly"));
        assertTrue(setCookie.contains("SameSite=Strict"));
        assertTrue(setCookie.contains("Path=/api/v1/auth"));

        String body = result.getResponse().getContentAsString();
        String accessToken = JsonPath.read(body, "$.token");
        return new RegisteredUser(accessToken, extractCookieValue(setCookie), email);
    }

    private CsrfToken fetchCsrfToken() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn();
        Cookie cookie = result.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(cookie, "CSRF bootstrap should set the XSRF-TOKEN cookie");
        String token = JsonPath.read(result.getResponse().getContentAsString(), "$.token");
        assertEquals(cookie.getValue(), token);
        return new CsrfToken(token, cookie);
    }

    private MockHttpServletRequestBuilder withCsrf(MockHttpServletRequestBuilder builder, CsrfToken csrf) {
        return builder.cookie(csrf.cookie()).header("X-XSRF-TOKEN", csrf.value());
    }

    private String extractCookieValue(String setCookie) {
        Matcher matcher = COOKIE_VALUE.matcher(setCookie);
        assertTrue(matcher.find(), "Set-Cookie header should contain the refresh token");
        return matcher.group(1);
    }

    private String uniqueEmail() {
        return "security-" + UUID.randomUUID() + "@example.com";
    }

    private record RegisteredUser(String accessToken, String refreshToken, String email) {
    }

    private record CsrfToken(String value, Cookie cookie) {
    }
}
