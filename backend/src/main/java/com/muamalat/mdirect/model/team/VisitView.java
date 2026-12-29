package com.muamalat.mdirect.model.team;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;

public record VisitView(
    String id,
    UUID leadId,
    String clientName,
    UUID rmUserId,
    String rmNik,
    String rmName,
    UUID branchId,
    String branchCode,
    String branchName,
    String branchRegion,
    String bmName,
    String product,
    String status,
    String statusCode,
    String statusName,
    String closedResult,
    BigDecimal amount,
    String activityTypeCode,
    String activityType,
    String activityResult,
    String visitLocation,
    Double lat,
    Double lng,
    Instant visitedAt,
    List<String> photoKeys) {}
