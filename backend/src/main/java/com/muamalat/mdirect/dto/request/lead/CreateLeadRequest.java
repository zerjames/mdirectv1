package com.muamalat.mdirect.dto.request.lead;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;

public record CreateLeadRequest(
    @NotBlank String referenceNo,
    @NotBlank String clientName,
    @JsonAlias("customerCategory") String customerCategoryId,
    @JsonAlias("segment") String segmentId,
    @JsonAlias("product") String productId,
    @JsonAlias("leadsType") String leadTypeId,
    @DecimalMin("0") BigDecimal amount,
    @Pattern(regexp = "[A-Za-z]{3}") String currencyCode,
    String remarks) {}
