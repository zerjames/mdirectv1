package com.muamalat.mdirect.model.leave;

import java.time.*;
import java.util.*;

public record LeaveState(
    UUID id,
    UUID applicantUserId,
    UUID approverPositionId,
    String statusCode,
    LocalDate startDate,
    LocalDate endDate) {}
