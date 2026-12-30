package com.muamalat.mdirect.dto.response.admin;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.*;

public record AdminRecordResponse(
    UUID id,
    @Schema(description = "Kolom resource dalam camelCase, termasuk createdAt/updatedAt. Password dan hash session tidak dikembalikan.")
    Map<String, Object> data) {}
