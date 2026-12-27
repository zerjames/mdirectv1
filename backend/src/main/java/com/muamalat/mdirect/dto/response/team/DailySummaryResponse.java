package com.muamalat.mdirect.dto.response.team;

import java.time.*;
import java.util.*;

public record DailySummaryResponse(
    long leadsCreated, long followUpActivities, long leadsFollowedUp) {}
