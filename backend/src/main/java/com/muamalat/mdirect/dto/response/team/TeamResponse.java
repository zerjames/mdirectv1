package com.muamalat.mdirect.dto.response.team;

import java.time.*;
import java.util.*;

public record TeamResponse(
    com.muamalat.mdirect.dto.response.user.UserResponse supervisor,
    List<TeamMemberResponse> members,
    LocalDate startDate,
    LocalDate endDate,
    int rangeDays,
    int callTargetPerDay,
    int visitTargetPerDay) {}
