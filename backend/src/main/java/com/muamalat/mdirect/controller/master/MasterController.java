package com.muamalat.mdirect.controller.master;

import com.muamalat.mdirect.dto.response.master.MasterResponse;
import com.muamalat.mdirect.service.master.MasterService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/master")
public class MasterController {
  private final MasterService service;

  public MasterController(MasterService service) {
    this.service = service;
  }

  @GetMapping
  public MasterResponse all() {
    return service.all();
  }
}
