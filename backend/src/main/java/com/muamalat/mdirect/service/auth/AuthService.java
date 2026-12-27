package com.muamalat.mdirect.service.auth;

import com.muamalat.mdirect.dto.request.auth.LoginRequest;
import com.muamalat.mdirect.dto.response.auth.LoginResponse;
import com.muamalat.mdirect.exception.BusinessException;
import com.muamalat.mdirect.mapper.UserMapper;
import com.muamalat.mdirect.repository.auth.SessionRepository;
import com.muamalat.mdirect.repository.user.UserRepository;
import com.muamalat.mdirect.security.JwtService;
import com.muamalat.mdirect.service.user.UserService;
import java.time.Clock;
import java.util.stream.Stream;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
  private final UserRepository users;
  private final UserService profiles;
  private final UserMapper mapper;
  private final PasswordEncoder passwords;
  private final JwtService jwt;
  private final SessionRepository sessions;
  private final Clock clock;

  public AuthService(
      UserRepository users,
      UserService profiles,
      UserMapper mapper,
      PasswordEncoder passwords,
      JwtService jwt,
      SessionRepository sessions,
      Clock clock) {
    this.users = users;
    this.profiles = profiles;
    this.mapper = mapper;
    this.passwords = passwords;
    this.jwt = jwt;
    this.sessions = sessions;
    this.clock = clock;
  }

  @Transactional
  public LoginResponse login(LoginRequest request) {
    String identifier =
        Stream.of(request.identifier(), request.username(), request.salesAccount(), request.nik())
            .filter(s -> s != null && !s.isBlank())
            .map(String::trim)
            .findFirst()
            .orElse("");
    var user = users.activeByIdentifier(identifier).orElseThrow(this::invalidLogin);
    boolean valid;
    try {
      valid = passwords.matches(request.password(), user.passwordHash());
    } catch (IllegalArgumentException e) {
      valid = false;
    }
    if (!valid) throw invalidLogin();
    var profile = profiles.profile(user.id());
    String token = jwt.generateToken(user.id(), profile.uiRole(), user.salesAccount());
    var now = clock.instant();
    sessions.create(
        user.id(), JwtService.sha256Hex(token), now, now.plusMillis(jwt.getExpirationMs()));
    return new LoginResponse(token, mapper.response(profile));
  }

  private BusinessException invalidLogin() {
    return new BusinessException(
        HttpStatus.UNAUTHORIZED, "Username / Sales Account atau password tidak valid.");
  }
}
