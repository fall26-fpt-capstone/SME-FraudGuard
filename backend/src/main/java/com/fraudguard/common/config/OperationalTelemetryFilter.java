package com.fraudguard.common.config;

import com.fraudguard.common.dto.OperationalFailure;
import com.fraudguard.common.service.OperationalTelemetry;

import jakarta.servlet.*;
import jakarta.servlet.http.*;

import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.*;
import java.util.*;

@Component
public class OperationalTelemetryFilter extends OncePerRequestFilter
        implements OperationalTelemetry {
    private final ArrayDeque<OperationalFailure> recent = new ArrayDeque<>();
    private final Clock clock;
    private final Instant startedAt;

    public OperationalTelemetryFilter(Clock clock) {
        this.clock = clock;
        this.startedAt = Instant.now();
    }

    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        UUID reference = UUID.randomUUID();
        response.setHeader("X-Request-ID", reference.toString());
        boolean failed = false;
        try {
            chain.doFilter(request, response);
        } catch (ServletException | IOException | RuntimeException ex) {
            failed = true;
            throw ex;
        } finally {
            int status = failed ? 500 : response.getStatus();
            if (status >= 500
                    || (status >= 400
                            && request.getRequestURI()
                                    .startsWith(request.getContextPath() + "/api/v1/ingestion/"))) {
                String category =
                        request.getRequestURI()
                                        .startsWith(request.getContextPath() + "/api/v1/ingestion/")
                                ? "INGESTION"
                                : "HTTP";
                synchronized (recent) {
                    while (recent.size() >= 1000) recent.removeFirst();
                    recent.addLast(
                            new OperationalFailure(reference, clock.instant(), category, status));
                }
            }
        }
    }

    public List<OperationalFailure> failures(Instant from, Instant to) {
        synchronized (recent) {
            return recent.stream()
                    .filter(f -> !f.occurredAt().isBefore(from) && f.occurredAt().isBefore(to))
                    .toList();
        }
    }

    public Instant startedAt() {
        return startedAt;
    }
}
