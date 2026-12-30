package com.muamalat.mdirect.dto.response.report;

import java.math.BigDecimal;
import java.time.LocalDate;

public record ReportItemResponse(
    LocalDate recordDate,
    String salesAccount,
    String upline,
    String referenceNo,
    String clientName,
    String leadsType,
    String activity,
    String result,
    LocalDate createdDate,
    LocalDate expiredDate,
    LocalDate closeDate,
    String product,
    String productCategory,
    BigDecimal amount,
    String status,
    int aging,
    String remarks) {}
