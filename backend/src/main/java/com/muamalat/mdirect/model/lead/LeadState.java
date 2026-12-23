package com.muamalat.mdirect.model.lead;

import java.time.*;
import java.util.*;

public record LeadState(
    UUID id,
    UUID ownerId,
    UUID unitId,
    UUID statusId,
    String statusClass,
    LocalDate dueDate,
    LocalDate expiredDate) {}
