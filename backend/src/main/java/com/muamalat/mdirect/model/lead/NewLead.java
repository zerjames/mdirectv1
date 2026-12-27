package com.muamalat.mdirect.model.lead;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record NewLead(
    UUID customerId,
    UUID segmentId,
    UUID productId,
    UUID unitId,
    UUID typeId,
    UUID ownerId,
    UUID statusId,
    BigDecimal amount,
    String currencyCode,
    LocalDate dueDate,
    LocalDate expiredDate,
    String remarks) {}
