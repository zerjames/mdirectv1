package com.muamalat.mdirect.service.auth;

import com.muamalat.mdirect.repository.auth.SessionRepository;
import com.muamalat.mdirect.security.JwtService;
import java.time.Clock;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class SessionService {
  private final SessionRepository sessions;
  private final Clock clock;

  public SessionService(SessionRepository sessions, Clock clock) {
    this.sessions = sessions;
    this.clock = clock;
  }

  public boolean validate(UUID user, String token) {
    return sessions.validateAndTouch(user, JwtService.sha256Hex(token), clock.instant());
  }

  public void logout(UUID user, String token) {
    sessions.logout(user, JwtService.sha256Hex(token), clock.instant());
  }
}
