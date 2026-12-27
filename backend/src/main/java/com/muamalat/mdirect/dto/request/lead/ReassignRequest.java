package com.muamalat.mdirect.dto.request.lead;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotBlank;
import java.time.*;
import java.util.*;

public record ReassignRequest(
    @JsonAlias({"newOwnerUserId", "toUserId"}) @NotBlank String targetUserId, String reason) {}
