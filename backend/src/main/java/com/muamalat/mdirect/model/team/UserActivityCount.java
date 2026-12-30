package com.muamalat.mdirect.model.team;

import java.util.*;

public record UserActivityCount(UUID userId, String activityCode, String activityName, int count) {}
