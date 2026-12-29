package com.muamalat.mdirect.dto.response.master;

import com.muamalat.mdirect.dto.response.common.WorkScheduleResponse;
import java.time.*;
import java.util.*;

public record MasterResponse(
    List<ActivityTypeResponse> activities,
    List<ActivityResultResponse> activityResults,
    List<String> segments,
    List<String> products,
    List<LookupResponse> segmentItems,
    List<LookupResponse> productItems,
    List<LookupResponse> customerCategories,
    List<LookupResponse> leadTypes,
    List<LookupResponse> leadSources,
    List<LookupResponse> workModes,
    List<LookupResponse> leaveTypes,
    List<LookupResponse> leaveStatuses,
    WorkScheduleResponse workSchedule,
    Map<String, String> settings) {}
