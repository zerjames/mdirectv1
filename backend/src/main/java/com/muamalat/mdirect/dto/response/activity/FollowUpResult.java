package com.muamalat.mdirect.dto.response.activity;

import java.time.*;
import java.util.*;

public record FollowUpResult(UUID activityId, String status, List<String> photoKeys) {}
