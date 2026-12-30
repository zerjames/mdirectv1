package com.muamalat.mdirect.service.organization;

import com.muamalat.mdirect.exception.BusinessException;
import com.muamalat.mdirect.model.lead.LeadState;
import com.muamalat.mdirect.model.organization.*;
import com.muamalat.mdirect.repository.organization.OrganizationRepository;
import com.muamalat.mdirect.service.user.UserService;
import java.util.*;
import org.springframework.stereotype.Service;

@Service
public class AccessService {
  private final OrganizationRepository organizations;
  private final UserService users;

  public AccessService(OrganizationRepository organizations, UserService users) {
    this.organizations = organizations;
    this.users = users;
  }

  public AccessScope scope(UUID actor) {
    users.requireActive(actor);
    return new AccessScope(
        actor,
        Set.copyOf(organizations.descendants(actor)),
        Set.copyOf(organizations.scopedUnits(actor)));
  }

  public Set<UUID> monitoredUsers(AccessScope scope) {
    var ids = new HashSet<>(scope.descendantUsers());
    ids.addAll(organizations.usersInUnits(scope.unitIds()));
    ids.remove(scope.actorId());
    return Set.copyOf(ids);
  }

  public void requireMonitoring(AccessScope scope) {
    if (!scope.canMonitor()
        && !organizations.supervisors(Set.of(scope.actorId())).contains(scope.actorId()))
      throw BusinessException.forbidden();
  }

  public boolean canView(AccessScope scope, LeadState lead) {
    return scope.ownerIds().contains(lead.ownerId()) || scope.unitIds().contains(lead.unitId());
  }

  public void requireView(AccessScope scope, LeadState lead) {
    if (!canView(scope, lead)) throw BusinessException.forbidden();
  }

  public void requireOwner(UUID actor, LeadState lead) {
    users.requireActive(actor);
    if (!actor.equals(lead.ownerId())) throw BusinessException.forbidden();
  }

  public boolean canReassign(AccessScope scope, LeadState lead) {
    return (scope.descendantUsers().contains(lead.ownerId())
            || scope.unitIds().contains(lead.unitId()))
        && scope.canMonitor();
  }

  public void requireReassign(AccessScope scope, LeadState lead, UUID target) {
    if (!canReassign(scope, lead)) throw BusinessException.forbidden();
    var destination = users.profile(target);
    var primary = destination.primary();
    if (primary == null || destination.canMonitorTeam())
      throw BusinessException.badRequest("Tujuan harus RM aktif dengan penempatan utama.");
    boolean hierarchy =
        scope.descendantUsers().contains(lead.ownerId())
            && organizations.containsDescendantPosition(scope.actorId(), primary.positionId());
    boolean unitScope =
        scope.unitIds().contains(lead.unitId()) && scope.unitIds().contains(primary.unitId());
    if (!hierarchy && !unitScope) throw BusinessException.forbidden();
  }

  public void requireBulkReassign(AccessScope scope, UUID sourceUserId, UUID targetUserId) {
    requireMonitoring(scope);
    if (!scope.canMonitor()) throw BusinessException.forbidden();
    if (sourceUserId.equals(targetUserId))
      throw BusinessException.conflict("RM tujuan tidak boleh sama dengan RM asal.");
    var source = users.profile(sourceUserId);
    var sourcePrimary = source.primary();
    if (sourcePrimary == null || source.canMonitorTeam())
      throw BusinessException.badRequest(
          "RM asal harus merupakan akun RM aktif dengan penempatan utama.");
    var destination = users.profile(targetUserId);
    var targetPrimary = destination.primary();
    if (targetPrimary == null || destination.canMonitorTeam())
      throw BusinessException.badRequest("Tujuan harus RM aktif dengan penempatan utama.");
    boolean hierarchy =
        scope.descendantUsers().contains(sourceUserId)
            && organizations.containsDescendantPosition(
                scope.actorId(), targetPrimary.positionId());
    boolean unitScope =
        scope.unitIds().contains(sourcePrimary.unitId())
            && scope.unitIds().contains(targetPrimary.unitId());
    if (!hierarchy && !unitScope) throw BusinessException.forbidden();
  }

  public Set<UUID> activePositions(UUID actor) {
    users.requireActive(actor);
    var ids = new HashSet<UUID>();
    organizations.assignments(Set.of(actor)).forEach(a -> ids.add(a.assignment().positionId()));
    return Set.copyOf(ids);
  }

  public boolean canViewUser(AccessScope scope, UUID user) {
    return scope.actorId().equals(user) || monitoredUsers(scope).contains(user);
  }
}
