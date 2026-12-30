package com.muamalat.mdirect.model.organization;

import java.time.*;
import java.util.*;

public record Assignment(
    UUID id,
    UUID positionId,
    UUID unitId,
    UUID supervisorPositionId,
    boolean primary,
    String positionCode,
    String positionName,
    String unitCode,
    String unitName,
    String region,
    String workStartTime,
    String cutoffTime,
    String timezone,
    UUID supervisorUserId,
    String supervisorSalesAccount,
    String supervisorName,
    String supervisorPositionName) {}
