package com.muamalat.mdirect.dto.request.auth;

import jakarta.validation.constraints.NotBlank;
import java.time.*;
import java.util.*;

public record LoginRequest(
    String identifier,
    String username,
    String salesAccount,
    String nik,
    @NotBlank String password) {}
