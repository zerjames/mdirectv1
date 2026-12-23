package com.muamalat.mdirect.dto.response.common;

import java.time.*;
import java.util.*;

public record HealthResponse(String status, String service, String schema, int tableCount) {}
