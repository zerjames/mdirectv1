package com.muamalat.mdirect.dto.response.team;

import java.time.*;
import java.util.*;

public record AssignableRmResponse(
    UUID userId,
    String username,
    String salesAccount,
    String nik,
    String name,
    String position,
    UUID unitId,
    String unitCode,
    String unitName,
    String region,
    String role,
    String attendanceToday,
    boolean inMyTeam) {}
