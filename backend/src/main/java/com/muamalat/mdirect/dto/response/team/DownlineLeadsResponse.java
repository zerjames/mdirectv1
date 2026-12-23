package com.muamalat.mdirect.dto.response.team;

import java.time.*;
import java.util.*;

public record DownlineLeadsResponse(
    com.muamalat.mdirect.dto.response.user.UserResponse staff,
    List<com.muamalat.mdirect.dto.response.lead.LeadResponse> leads) {}
