package com.muamalat.mdirect.dto.response.lead;

import java.time.*;
import java.util.*;

public record ReassignResponse(
    String message,
    UUID eventId,
    UUID previousOwnerUserId,
    UUID newOwnerUserId,
    LeadResponse lead) {}
