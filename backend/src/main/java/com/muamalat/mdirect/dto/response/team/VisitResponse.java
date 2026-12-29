package com.muamalat.mdirect.dto.response.team;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;

public record VisitResponse(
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
    String activityType,
    String activityResult,
    String visitLocation,
    Double lat,
    Double lng,
    Instant visitedAt,
    String photoPath,
    String photoName) {}
