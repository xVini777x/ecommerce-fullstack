package com.portfolio.ecommerce.security.token;

import com.portfolio.ecommerce.security.auth.AuthResult;
import com.portfolio.ecommerce.security.auth.AuthService;
import com.portfolio.ecommerce.security.auth.dto.RegisterRequest;
import com.portfolio.ecommerce.security.user.User;
import com.portfolio.ecommerce.security.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@ActiveProfiles("test")
class RefreshTokenConcurrencyIntegrationTest {

    @Autowired
    private AuthService authService;
    @Autowired
    private RefreshTokenService refreshTokenService;
    @Autowired
    private RefreshTokenRepository refreshTokenRepository;
    @Autowired
    private UserRepository userRepository;

    @Test
    void concurrentRotationOfSameTokenAllowsOnlyOneWinnerAndRevokesAllSessions() throws Exception {
        String email = "race-" + UUID.randomUUID() + "@example.com";
        AuthResult registered = authService.register(new RegisterRequest("Race User", email, "Password123"));
        String rawToken = registered.refreshToken();
        User user = userRepository.findByEmail(email).orElseThrow();

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Object> first = pool.submit(() -> rotateAfter(start, ready, rawToken));
            Future<Object> second = pool.submit(() -> rotateAfter(start, ready, rawToken));

            assertTrue(ready.await(5, TimeUnit.SECONDS), "Both workers should be ready");
            start.countDown();

            Object firstOutcome = first.get(10, TimeUnit.SECONDS);
            Object secondOutcome = second.get(10, TimeUnit.SECONDS);

            List<Object> outcomes = List.of(firstOutcome, secondOutcome);
            long successes = outcomes.stream().filter(RefreshTokenService.Rotation.class::isInstance).count();
            long rejections = outcomes.stream().filter(InvalidRefreshTokenException.class::isInstance).count();
            assertEquals(1, successes, "Exactly one concurrent rotation may succeed");
            assertEquals(1, rejections, "The losing rotation must be treated as token reuse");

            // Reuse detection revokes every active session of the user, including the winner's new token.
            List<RefreshToken> active = refreshTokenRepository.findAll().stream()
                    .filter(token -> token.getUser().getId().equals(user.getId()))
                    .filter(token -> token.getRevokedAt() == null)
                    .toList();
            assertTrue(active.isEmpty(), "No session should remain active after reuse detection");
        } finally {
            pool.shutdownNow();
        }
    }

    private Object rotateAfter(CountDownLatch start, CountDownLatch ready, String rawToken) throws Exception {
        ready.countDown();
        start.await(5, TimeUnit.SECONDS);
        try {
            return refreshTokenService.rotate(rawToken);
        } catch (InvalidRefreshTokenException ex) {
            return ex;
        }
    }
}
