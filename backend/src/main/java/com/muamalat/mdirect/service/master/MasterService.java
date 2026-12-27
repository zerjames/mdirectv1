package com.muamalat.mdirect.service.master;

import com.muamalat.mdirect.dto.response.master.*;
import com.muamalat.mdirect.model.master.Lookup;
import com.muamalat.mdirect.repository.master.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MasterService {
  private final MasterRepository masters;

  public MasterService(MasterRepository masters) {
    this.masters = masters;
  }

  private LookupResponse item(Lookup l) {
    return new LookupResponse(l.id(), l.code(), l.name());
  }

  private List<LookupResponse> items(MasterTable table) {
    return masters.all(table).stream().map(this::item).toList();
  }

  @Transactional(readOnly = true)
  public MasterResponse all() {
    var activities =
        masters.all(MasterTable.ACTIVITY_TYPE).stream()
            .map(
                a ->
                    new ActivityTypeResponse(
                        a.id(),
                        a.id(),
                        a.code(),
                        a.name(),
                        ActivityPolicy.requiresGeotag(a.code(), a.name())))
            .toList();
    var results =
        masters.statuses().stream()
            .filter(
                s -> !Set.of("OPEN", "PENDING", "CLOSED", "CLOSED_BY_SYSTEM").contains(s.code()))
            .sorted(
                Comparator.comparingInt(
                    s ->
                        switch (s.statusClassCode()) {
                          case "OPEN" -> 0;
                          case "PENDING" -> 1;
                          default -> 2;
                        }))
            .map(
                s ->
                    new ActivityResultResponse(
                        s.id(),
                        s.id(),
                        s.code(),
                        s.name(),
                        s.statusClassCode(),
                        ActivityPolicy.statusTitle(s.statusClassCode())))
            .toList();
    var segments = items(MasterTable.SEGMENT);
    var products = items(MasterTable.PRODUCT);
    var types = items(MasterTable.LEAD_TYPE);
    return new MasterResponse(
        activities,
        results,
        segments.stream().map(LookupResponse::name).toList(),
        products.stream().map(LookupResponse::name).toList(),
        segments,
        products,
        items(MasterTable.CUSTOMER_CATEGORY),
        types,
        types,
        items(MasterTable.WORK_MODE),
        items(MasterTable.LEAVE_TYPE),
        items(MasterTable.LEAVE_STATUS),
        Map.of("cutoff_time", "17:00", "default_own_lead_due_days", "7"));
  }
}
