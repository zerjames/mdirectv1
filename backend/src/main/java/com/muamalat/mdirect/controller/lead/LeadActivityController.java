package com.muamalat.mdirect.controller.lead;

import com.muamalat.mdirect.dto.request.activity.FollowUpRequest;
import com.muamalat.mdirect.dto.response.activity.FollowUpResponse;
import com.muamalat.mdirect.service.activity.ActivityService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.*;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@Tag(name = "Activities")
@RestController
@RequestMapping("/api/v1/leads/{leadId}")
public class LeadActivityController {
  private final ActivityService service;

  public LeadActivityController(ActivityService service) {
    this.service = service;
  }

  @PostMapping(
      value = {"/follow-up", "/activities"},
      consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  @Operation(summary = "Catat follow-up, hasil, geotag, dan foto")
  public FollowUpResponse submit(
      Authentication actor,
      @PathVariable UUID leadId,
      @Valid @ModelAttribute FollowUpRequest request,
      @RequestParam(required = false) MultipartFile photo,
      @RequestParam(required = false) List<MultipartFile> photos) {
    var files = new ArrayList<MultipartFile>();
    if (photo != null && !photo.isEmpty()) files.add(photo);
    if (photos != null) photos.stream().filter(f -> !f.isEmpty()).forEach(files::add);
    return service.submit(UUID.fromString(actor.getName()), leadId, request, files);
  }
}
