package com.muamalat.mdirect.model.team;

import java.time.*;
import java.util.*;

public record TrendCount(LocalDate dateKey, String activityCode, String activityName, int count) {}
