package com.portfolio.ecommerce.security.user;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);

    /**
     * Avança o último time-step TOTP aceito somente se ele for mais novo que o
     * registrado, prevenindo replay concorrente do mesmo código.
     */
    @Modifying(flushAutomatically = true)
    @Query("update User u set u.totpLastUsedStep = :step "
            + "where u.id = :userId and (u.totpLastUsedStep is null or u.totpLastUsedStep < :step)")
    int advanceTotpStep(@Param("userId") Long userId, @Param("step") long step);
}
