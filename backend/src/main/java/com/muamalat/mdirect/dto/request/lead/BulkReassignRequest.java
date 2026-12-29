package com.muamalat.mdirect.dto.request.lead;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotBlank;

public record BulkReassignRequest(
    @JsonAlias({"fromUserId", "ownerUserId", "rmUserId"}) @NotBlank String sourceUserId,
    @JsonAlias({"newOwnerUserId", "toUserId"}) @NotBlank String targetUserId,
    String reason) {}
