package com.muamalat.mdirect.controller.auth;

import com.muamalat.mdirect.dto.request.auth.LoginRequest;
import com.muamalat.mdirect.dto.response.auth.LoginResponse;
import com.muamalat.mdirect.dto.response.common.MessageResponse;
import com.muamalat.mdirect.dto.response.user.UserResponse;
import com.muamalat.mdirect.mapper.UserMapper;
import com.muamalat.mdirect.service.auth.*;
import com.muamalat.mdirect.service.user.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Authentication")
@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
  private final AuthService auth;
  private final SessionService sessions;
  private final UserService users;
  private final UserMapper mapper;

  public AuthController(
      AuthService auth, SessionService sessions, UserService users, UserMapper mapper) {
    this.auth = auth;
    this.sessions = sessions;
    this.users = users;
    this.mapper = mapper;
  }

  @PostMapping("/login")
  @Operation(summary = "Login dengan username atau sales account")
  public LoginResponse login(@Valid @RequestBody LoginRequest request) {
    return auth.login(request);
  }

  @PostMapping("/logout")
  @Operation(summary = "Logout session saat ini")
  public MessageResponse logout(Authentication actor) {
    sessions.logout(UUID.fromString(actor.getName()), (String) actor.getCredentials());
    return new MessageResponse("Logout berhasil");
  }

  @GetMapping("/me")
  @Operation(summary = "Profil, penempatan, upline, dan target pengguna")
  public UserResponse me(Authentication actor) {
    return mapper.response(users.profile(UUID.fromString(actor.getName())));
  }
}
