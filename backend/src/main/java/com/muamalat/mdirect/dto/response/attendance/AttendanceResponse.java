package com.muamalat.mdirect.dto.response.attendance;

import java.time.*;
import java.util.*;

public record AttendanceResponse(
    boolean checkedIn,
    UUID attendanceId,
    LocalDate businessDate,
    UUID workModeId,
    String workModeCode,
    String workModeName,
    UUID leaveRequestId,
    Instant checkedInAt,
    Instant updatedAt) {}
