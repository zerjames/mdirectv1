package com.muamalat.mdirect.dto.request.leave;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;

public record LeaveRequest(
    @JsonAlias("leaveType") @NotBlank String leaveTypeId,
    @NotNull LocalDate startDate,
    @NotNull LocalDate endDate,
    @NotBlank String reason) {}
