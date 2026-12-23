package com.muamalat.mdirect.mapper;

import com.muamalat.mdirect.dto.response.leave.LeaveResponse;
import com.muamalat.mdirect.model.leave.LeaveView;
import com.muamalat.mdirect.service.storage.StorageService;
import org.springframework.stereotype.Component;

@Component
public class LeaveMapper {
  private final StorageService storage;

  public LeaveMapper(StorageService storage) {
    this.storage = storage;
  }

  public LeaveResponse response(LeaveView v, boolean canApprove) {
    return new LeaveResponse(
        v.leaveRequestId(),
        v.applicantUserId(),
        v.applicantName(),
        v.applicantSalesAccount(),
        v.applicantPosition(),
        v.applicantUnitName(),
        v.approverPositionId(),
        v.approverPositionName(),
        v.leaveTypeId(),
        v.leaveTypeCode(),
        v.leaveTypeName(),
        v.statusId(),
        v.statusCode(),
        v.statusName(),
        v.startDate(),
        v.endDate(),
        v.reason(),
        v.attachmentKeys(),
        v.submittedAt(),
        v.decidedByName(),
        v.decidedAt(),
        storage.urls(v.attachmentKeys()),
        canApprove);
  }
}
