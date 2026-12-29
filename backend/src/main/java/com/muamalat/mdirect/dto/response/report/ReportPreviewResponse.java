package com.muamalat.mdirect.dto.response.report;

import java.math.BigDecimal;
import java.util.List;

public record ReportPreviewResponse(
    List<ReportItemResponse> items,
    long totalRows,
    BigDecimal totalAmount,
    int page,
    int size,
    int totalPages) {}
