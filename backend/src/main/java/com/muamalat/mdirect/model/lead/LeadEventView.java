package com.muamalat.mdirect.model.lead;

import java.time.*;
import java.util.*;

public record LeadEventView(
    UUID eventId,
    UUID leadId,
    String eventTypeCode,
    String eventTypeName,
    String actorNik,
    String actorName,
    String previousOwnerName,
    String previousOwnerSalesAccount,
    String newOwnerName,
    String newOwnerSalesAccount,
    String newStatusName,
    String statusAfter,
    String remarks,
    Instant occurredAt,
    Instant createdAt) {}
