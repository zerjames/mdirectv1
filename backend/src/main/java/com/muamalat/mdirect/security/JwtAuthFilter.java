package com.muamalat.mdirect.security;

import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {
    private final JwtService jwtService;
    private final JdbcTemplate jdbc;

    public JwtAuthFilter(JwtService jwtService, JdbcTemplate jdbc) {
        this.jwtService = jwtService;
        this.jdbc = jdbc;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String header = req.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            String token = header.substring(7).trim();
            try {
                Claims claims = jwtService.parseToken(token);
                UUID userId = UUID.fromString(claims.getSubject());
                String role = claims.get("role", String.class);
                String tokenHash = JwtService.sha256Hex(token);

                Integer activeSession = jdbc.queryForObject("""
                        SELECT COUNT(*)
                        FROM logins l
                        JOIN users u ON u.id = l.user_id
                        WHERE l.session_token_hash = ?
                          AND l.user_id = ?
                          AND u.is_active = TRUE
                          AND l.logged_out_at IS NULL
                          AND l.revoked_at IS NULL
                          AND l.expires_at > CURRENT_TIMESTAMP
                        """, Integer.class, tokenHash, userId);

                if (activeSession != null && activeSession > 0) {
                    jdbc.update("UPDATE logins SET last_seen_at = CURRENT_TIMESTAMP WHERE session_token_hash = ?", tokenHash);
                    var auth = new UsernamePasswordAuthenticationToken(
                            userId.toString(),
                            token,
                            List.of(new SimpleGrantedAuthority("ROLE_" + (role != null ? role : "RM")))
                    );
                    SecurityContextHolder.getContext().setAuthentication(auth);
                } else {
                    SecurityContextHolder.clearContext();
                }
            } catch (Exception ignored) {
                SecurityContextHolder.clearContext();
            }
        }
        chain.doFilter(req, res);
    }
}
