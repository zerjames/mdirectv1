package com.muamalat.mdirect.service.leave;

import com.muamalat.mdirect.dto.request.leave.*;
import com.muamalat.mdirect.dto.response.leave.*;
import com.muamalat.mdirect.exception.BusinessException;
import com.muamalat.mdirect.mapper.LeaveMapper;
import com.muamalat.mdirect.repository.leave.LeaveRepository;
import com.muamalat.mdirect.repository.master.*;
import com.muamalat.mdirect.service.organization.AccessService;
import com.muamalat.mdirect.service.storage.StorageService;
import com.muamalat.mdirect.service.user.UserService;
import java.time.Clock;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

@Service
public class LeaveService {
  private final LeaveRepository leaves;
  private final MasterRepository masters;
  private final UserService users;
  private final AccessService access;
  private final LeaveMapper mapper;
  private final StorageService storage;
  private final TransactionTemplate transaction;
  private final Clock clock;

  public LeaveService(
      LeaveRepository leaves,
      MasterRepository masters,
      UserService users,
      AccessService access,
      LeaveMapper mapper,
      StorageService storage,
      PlatformTransactionManager manager,
      Clock clock) {
    this.leaves = leaves;
    this.masters = masters;
    this.users = users;
    this.access = access;
    this.mapper = mapper;
    this.storage = storage;
    this.transaction = new TransactionTemplate(manager);
    this.clock = clock;
  }

  @Transactional(readOnly = true)
  public List<LeaveResponse> mine(UUID actor) {
    return leaves.mine(actor).stream().map(v -> mapper.response(v, false)).toList();
  }

  @Transactional(readOnly = true)
  public List<LeaveResponse> approvals(UUID actor) {
    var scope = access.scope(actor);
    var positions = access.activePositions(actor);
    return leaves.approvals(actor, access.monitoredUsers(scope), positions).stream()
        .map(
            v ->
                mapper.response(
                    v,
                    v.statusCode().equals("PENDING") && positions.contains(v.approverPositionId())))
        .toList();
  }

  public LeaveMutationResponse submit(UUID actor, LeaveRequest request, List<MultipartFile> files) {
    if (request.startDate() == null
        || request.endDate() == null
        || request.endDate().isBefore(request.startDate())
        || request.reason() == null
        || request.reason().isBlank())
      throw BusinessException.badRequest("Tanggal atau alasan pengajuan tidak valid.");
    var assignment = users.primary(actor);
    if (assignment.supervisorPositionId() == null)
      throw BusinessException.conflict("Penempatan belum memiliki kursi atasan langsung.");
    var type = masters.require(MasterTable.LEAVE_TYPE, request.leaveTypeId());
    UUID pending = masters.requiredCode(MasterTable.LEAVE_STATUS, "PENDING");
    var keys = storage.upload(files, "leaves", false);
    try {
      return transaction.execute(
          tx -> {
            var current = users.primary(actor);
            if (!current.id().equals(assignment.id())
                || !Objects.equals(
                    current.supervisorPositionId(), assignment.supervisorPositionId()))
              throw BusinessException.conflict("Penempatan berubah. Muat ulang pengajuan.");
            UUID id =
                leaves.create(
                    actor,
                    current.id(),
                    current.supervisorPositionId(),
                    type.id(),
                    pending,
                    request.startDate(),
                    request.endDate(),
                    request.reason().trim(),
                    keys,
                    clock.instant());
            return new LeaveMutationResponse(id, "PENDING", "Pengajuan cuti berhasil dikirim.");
          });
    } catch (RuntimeException e) {
      storage.cleanup(keys);
      throw e;
    }
  }

  @Transactional
  public LeaveMutationResponse decide(UUID actor, UUID id, LeaveDecisionRequest request) {
    var leave =
        leaves
            .lock(id)
            .orElseThrow(() -> BusinessException.notFound("Pengajuan cuti tidak ditemukan."));
    if (actor.equals(leave.applicantUserId())
        || !access.activePositions(actor).contains(leave.approverPositionId()))
      throw BusinessException.forbidden();
    if (!leave.statusCode().equals("PENDING"))
      throw BusinessException.conflict("Pengajuan sudah diputuskan.");
    UUID status = masters.requiredCode(MasterTable.LEAVE_STATUS, request.decision());
    leaves.decide(id, status, actor, clock.instant());
    if (request.decision().equals("APPROVED"))
      leaves.attendance(leave, masters.requiredCode(MasterTable.WORK_MODE, "CUTI"));
    return new LeaveMutationResponse(
        id,
        request.decision(),
        request.decision().equals("APPROVED")
            ? "Pengajuan cuti disetujui."
            : "Pengajuan cuti ditolak.");
  }
}
