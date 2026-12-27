package com.muamalat.mdirect.dto.response.user;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;

public record TargetResponse(
    UUID targetId, String name, BigDecimal targetValue, String description) {}
