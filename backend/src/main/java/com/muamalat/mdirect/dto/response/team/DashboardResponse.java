package com.muamalat.mdirect.dto.response.team;

import java.time.*;
import java.util.*;

public record DashboardResponse(
    LocalDate startDate,
    LocalDate endDate,
    int rangeDays,
    int activeDays,
    int activeRmCount,
    int totalCalls,
    int totalVisits,
    double avgCallPerDay,
    double avgVisitPerDay,
    int callTargetPerDay,
    int visitTargetPerDay,
    DailySummaryResponse dailySummary,
    List<ActivityTrendResponse> activityTrend,
    List<com.muamalat.mdirect.dto.response.user.TargetResponse> targets,
    int unreadContentCount) {}
