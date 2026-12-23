package com.muamalat.mdirect.model.team;

import java.time.*;
import java.util.*;

public record LeadCounts(
    UUID userId, int actionedCount, int activeCount, int closedCount, int overdueCount) {}
