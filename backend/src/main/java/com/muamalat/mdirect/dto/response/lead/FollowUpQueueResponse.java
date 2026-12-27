package com.muamalat.mdirect.dto.response.lead;

import java.time.*;
import java.util.*;

public record FollowUpQueueResponse(
    long overdueCount,
    long pendingCount,
    long doneCount,
    long totalActive,
    List<LeadResponse> items) {}
