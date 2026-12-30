package com.muamalat.mdirect.dto.response.master;

import java.time.*;
import java.util.*;

public record ActivityTypeResponse(
    UUID id, UUID activityId, String code, String name, boolean requiresGeotag, String category) {}
