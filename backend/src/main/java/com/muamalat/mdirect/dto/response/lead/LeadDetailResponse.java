package com.muamalat.mdirect.dto.response.lead;

import java.time.*;
import java.util.*;

public record LeadDetailResponse(
    LeadResponse lead,
    boolean canEdit,
    boolean canReassign,
    List<com.muamalat.mdirect.dto.response.activity.ActivityResponse> activities,
    List<LeadEventResponse> events,
    List<PipelineResponse> pipeline,
    List<CommentResponse> comments) {}
