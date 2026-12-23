package com.muamalat.mdirect.dto.response.leave;

import java.time.*;
import java.util.*;

public record LeaveResponse(
    UUID leaveRequestId,
    UUID applicantUserId,
    String applicantName,
    String applicantSalesAccount,
    String applicantPosition,
    String applicantUnitName,
    UUID approverPositionId,
    String approverPositionName,
    UUID leaveTypeId,
    String leaveTypeCode,
    String leaveTypeName,
    UUID statusId,
    String statusCode,
    String statusName,
    LocalDate startDate,
    LocalDate endDate,
    String reason,
    List<String> attachmentKeys,
    Instant submittedAt,
    String decidedByName,
    Instant decidedAt,
    List<String> attachmentUrls,
    boolean canApprove) {}
