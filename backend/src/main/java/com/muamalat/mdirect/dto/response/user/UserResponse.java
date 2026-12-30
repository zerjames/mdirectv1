package com.muamalat.mdirect.dto.response.user;

import com.muamalat.mdirect.dto.response.common.WorkScheduleResponse;
import java.time.*;
import java.util.*;

public record UserResponse(
    UUID userId,
    String username,
    String salesAccount,
    String nik,
    String name,
    String position,
    String positionCode,
    UUID positionId,
    UUID assignmentId,
    UUID unitId,
    String unitCode,
    String unitName,
    String region,
    String role,
    List<String> roles,
    boolean canMonitorTeam,
    String mktCodes,
    String uplineNik,
    String uplineSalesAccount,
    String uplineName,
    String uplinePositionName,
    List<UplineNodeResponse> uplineChain,
    String attendanceToday,
    Instant attendanceCheckedInAt,
    WorkScheduleResponse workSchedule,
    List<TargetResponse> targets,
    int unreadContentCount) {}
