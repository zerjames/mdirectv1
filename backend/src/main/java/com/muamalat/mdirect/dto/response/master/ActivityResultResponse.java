package com.muamalat.mdirect.dto.response.master;

import java.time.*;
import java.util.*;

public record ActivityResultResponse(
    UUID id,
    UUID activityResultId,
    String code,
    String name,
    String statusClassCode,
    String status) {}
