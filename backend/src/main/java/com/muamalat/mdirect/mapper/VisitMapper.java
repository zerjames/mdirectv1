package com.muamalat.mdirect.mapper;

import com.muamalat.mdirect.dto.response.team.VisitResponse;
import com.muamalat.mdirect.model.team.VisitView;
import com.muamalat.mdirect.service.storage.StorageService;
import org.springframework.stereotype.Component;

@Component
public class VisitMapper {
  private final StorageService storage;

  public VisitMapper(StorageService storage) {
    this.storage = storage;
  }

  public VisitResponse response(VisitView v) {
    String first = v.photoKeys().isEmpty() ? null : v.photoKeys().getFirst();
    return new VisitResponse(
        v.id(),
        v.leadId(),
        v.clientName(),
        v.rmUserId(),
        v.rmNik(),
        v.rmName(),
        v.branchId(),
        v.branchCode(),
        v.branchName(),
        v.branchRegion(),
        v.bmName(),
        v.product(),
        v.status(),
        v.statusCode(),
        v.statusName(),
        v.closedResult(),
        v.amount(),
        v.activityType(),
        v.activityResult(),
        v.visitLocation(),
        v.lat(),
        v.lng(),
        v.visitedAt(),
        storage.url(first),
        StorageService.fileName(first));
  }
}
