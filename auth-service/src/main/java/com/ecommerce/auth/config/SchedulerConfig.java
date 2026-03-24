package com.ecommerce.auth.config;

import com.ecommerce.auth.service.AuthService;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Configuration;
import reactor.core.publisher.Flux;

import java.time.Duration;

@Configuration
@RequiredArgsConstructor
@Slf4j
public class SchedulerConfig {

    private final AuthService authService;

    /** Purge expired / revoked refresh tokens nightly at 03:00 (approximated via interval) */
    @PostConstruct
    public void scheduleTokenPurge() {
        // Run once per day; initial delay of 1 hour to avoid startup noise
        Flux.interval(Duration.ofHours(1), Duration.ofHours(24))
                .flatMap(tick -> authService.purgeExpiredTokens())
                .subscribe(
                        count -> log.debug("[SchedulerConfig] Token purge tick: deleted={}", count),
                        err   -> log.error("[SchedulerConfig] Token purge error", err)
                );
    }
}
