package com.muamalat.mdirect.dto.request.leave;

import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;

public record LeaveDecisionRequest(
    @Pattern(regexp = "APPROVED|REJECTED") @NotBlank String decision) {}
