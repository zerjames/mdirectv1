package com.muamalat.mdirect.dto.response.lead;

import java.util.*;

public record BulkReassignResponse(
    String message,
    int movedCount,
    UUID sourceOwnerUserId,
    UUID targetOwnerUserId,
    List<UUID> movedLeadIds,
    List<UUID> eventIds) {}
