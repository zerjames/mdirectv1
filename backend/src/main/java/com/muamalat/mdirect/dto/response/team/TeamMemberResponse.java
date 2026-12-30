package com.muamalat.mdirect.dto.response.team;

import java.time.*;
import java.util.*;

public record TeamMemberResponse(
    UUID userId,
    String username,
    String salesAccount,
    String nik,
    String name,
    String position,
    String role,
    UUID unitId,
    String unitCode,
    String unitName,
    String region,
    String mktCodes,
    String attendanceToday,
    int actionedCount,
    int totalLeads,
    int activeLeads,
    int closedTotal,
    int closedWon,
    int closedLost,
    int activeCount,
    int closedCount,
    int closedWonCount,
    int overdueCount,
    int totalCalls,
    int totalVisits,
    int rangeDays,
    int cutiDays,
    int activeWorkDays,
    double avgCallPerDay,
    double avgVisitPerDay,
    boolean onLeave,
    String performanceStatus) {}
