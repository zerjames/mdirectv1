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
    LocalDate expiredDate) {
  public boolean isClosed() {
    return "CLOSED".equalsIgnoreCase(statusClass);
  }

  public boolean isOverdue(LocalDate today) {
    return !isClosed() && dueDate != null && dueDate.isBefore(today);
  }

  public boolean isExpired(LocalDate today) {
    return !isClosed() && expiredDate != null && expiredDate.isBefore(today);
  }

  public boolean canFollowUp(LocalDate today) {
    return !isClosed() && !isOverdue(today) && !isExpired(today);
  }
}
