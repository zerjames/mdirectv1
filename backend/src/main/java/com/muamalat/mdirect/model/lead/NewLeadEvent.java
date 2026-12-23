package com.muamalat.mdirect.model.lead;

import java.time.Instant;
import java.util.UUID;

public record NewLeadEvent(
    UUID leadId,
    UUID typeId,
    UUID actorId,
    UUID previousOwnerId,
    UUID newOwnerId,
    UUID previousStatusId,
    UUID newStatusId,
    Instant occurredAt,
    String remarks) {}
