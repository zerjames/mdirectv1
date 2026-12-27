package com.muamalat.mdirect.model.organization;

import java.util.*;

public record AccessScope(UUID actorId, Set<UUID> descendantUsers, Set<UUID> unitIds) {
  public Set<UUID> ownerIds() {
    var ids = new HashSet<>(descendantUsers);
    ids.add(actorId);
    return Set.copyOf(ids);
  }

  public boolean canMonitor() {
    return !descendantUsers.isEmpty() || !unitIds.isEmpty();
  }
}
