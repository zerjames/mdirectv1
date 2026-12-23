package com.muamalat.mdirect.dto.response.auth;

import java.time.*;
import java.util.*;

public record LoginResponse(
    String token, com.muamalat.mdirect.dto.response.user.UserResponse user) {}
