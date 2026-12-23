package com.muamalat.mdirect.dto.response.leave;

import java.time.*;
import java.util.*;

public record LeaveMutationResponse(UUID leaveRequestId, String statusCode, String message) {}
