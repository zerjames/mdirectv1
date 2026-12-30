package com.muamalat.mdirect.model.user;

import java.time.*;
import java.util.*;

public record UserProfile(
    UserAccount account,
    com.muamalat.mdirect.model.organization.Assignment primary,
    List<com.muamalat.mdirect.model.organization.Assignment> assignments,
    List<com.muamalat.mdirect.model.organization.UplineNode> uplineChain,
    List<String> roles,
    String uiRole,
    boolean canMonitorTeam,
    String attendanceToday,
    Instant attendanceCheckedInAt,
    List<Target> targets,
    int unreadContentCount) {}
