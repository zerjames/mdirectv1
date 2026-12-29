package com.muamalat.mdirect.service.activity;

import com.muamalat.mdirect.dto.request.activity.FollowUpRequest;
import com.muamalat.mdirect.dto.response.activity.*;
import com.muamalat.mdirect.exception.BusinessException;
import com.muamalat.mdirect.model.lead.LeadState;
import com.muamalat.mdirect.repository.activity.ActivityRepository;
import com.muamalat.mdirect.repository.lead.LeadRepository;
import com.muamalat.mdirect.repository.master.*;
import com.muamalat.mdirect.service.lead.LeadService;
import com.muamalat.mdirect.service.master.ActivityPolicy;
import com.muamalat.mdirect.service.organization.AccessService;
import com.muamalat.mdirect.service.storage.StorageService;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

@Service
public class ActivityService {
  private final ActivityRepository activities;
  private final LeadRepository leads;
  private final MasterRepository masters;
  private final AccessService access;
  private final StorageService storage;
  private final TransactionTemplate transaction;
  private final Clock clock;

  public ActivityService(
      ActivityRepository activities,
      LeadRepository leads,
      MasterRepository masters,
      AccessService access,
      StorageService storage,
      PlatformTransactionManager manager,
      Clock clock) {
    this.activities = activities;
    this.leads = leads;
    this.masters = masters;
    this.access = access;
    this.storage = storage;
    this.transaction = new TransactionTemplate(manager);
    this.clock = clock;
  }

  private LeadState writable(UUID actor, UUID id, boolean lock) {
    var lead =
        leads
            .state(id, lock)
            .orElseThrow(() -> BusinessException.notFound("Lead tidak ditemukan."));
    access.requireOwner(actor, lead);
    var today = LocalDate.now(clock);
    if (!lead.canFollowUp(today)) {
      if (lead.isOverdue(today) || lead.isExpired(today))
        throw BusinessException.conflict(
            "Lead sudah melewati tenggat (Overdue) dan tidak dapat di-follow up lagi.");
      throw BusinessException.conflict(
          "Lead sudah berstatus Closed / Closed By System dan tidak dapat di-follow up lagi.");
    }
    return lead;
  }

  public FollowUpResponse submit(
      UUID actor, UUID id, FollowUpRequest request, List<MultipartFile> files) {
    writable(actor, id, false);
    var type = masters.require(MasterTable.ACTIVITY_TYPE, request.activityType());
    var status = masters.status(request.activityResult());
    boolean isVisitActivity = ActivityPolicy.requiresGeotag(type.code(), type.name());
    Double lat = request.visitLat(), lng = request.visitLng();
    if ((lat == null) != (lng == null)
        || (lat != null
            && (!Double.isFinite(lat)
                || !Double.isFinite(lng)
                || lat < -90
                || lat > 90
                || lng < -180
                || lng > 180))) throw BusinessException.badRequest("Koordinat lokasi tidak valid.");
    if (isVisitActivity && lat == null)
      throw BusinessException.badRequest("Aktivitas kunjungan memerlukan geotag lokasi.");
    Double persistedLat = isVisitActivity ? lat : null;
    Double persistedLng = isVisitActivity ? lng : null;
    String persistedLocation = isVisitActivity ? LeadService.clean(request.visitLocation()) : null;
    var keys = storage.upload(files, "activities", true);
    try {
      return transaction.execute(
          tx -> {
            writable(actor, id, true);
            UUID activity =
                activities.create(
                    actor,
                    type.id(),
                    clock.instant(),
                    LeadService.clean(request.remarks()),
                    keys,
                    persistedLat,
                    persistedLng,
                    persistedLocation);
            activities.result(
                id,
                activity,
                status.id(),
                request.nextActionDate(),
                LeadService.clean(request.remarks()));
            leads.updateStatus(
                id,
                status.id(),
                status.statusClassCode(),
                request.nextActionDate(),
                clock.instant());
            return new FollowUpResponse(
                "Follow up berhasil disimpan",
                new FollowUpResult(
                    activity, ActivityPolicy.statusTitle(status.statusClassCode()), keys));
          });
    } catch (RuntimeException e) {
      storage.cleanup(keys);
      throw e;
    }
  }
}
