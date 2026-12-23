package com.muamalat.mdirect.dto.request.attendance;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotBlank;
import java.time.*;
import java.util.*;

public record AttendanceRequest(@JsonAlias("mode") @NotBlank String workMode) {}
