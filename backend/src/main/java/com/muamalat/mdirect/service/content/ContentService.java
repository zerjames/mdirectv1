package com.muamalat.mdirect.service.content;

import static com.muamalat.mdirect.jooq.generated.Tables.*;
import com.muamalat.mdirect.dto.response.admin.AdminRecordResponse;
import com.muamalat.mdirect.exception.BusinessException;
import com.muamalat.mdirect.repository.admin.AdminRepository;
import com.muamalat.mdirect.repository.content.ContentRepository;
import com.muamalat.mdirect.service.admin.AdminAccess;
import com.muamalat.mdirect.service.user.UserService;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class ContentService {
  private final ContentRepository content;
  private final AdminRepository rows;
  private final AdminAccess access;
  private final UserService users;
  private final Clock clock;
  public ContentService(ContentRepository content, AdminRepository rows, AdminAccess access, UserService users, Clock clock) {
    this.content = content; this.rows = rows; this.access = access; this.users = users; this.clock = clock;
  }

  public Map<String, Integer> distribute(UUID actor, UUID id) {
    access.require(actor);
    var item = rows.lock(CONTENT_ITEMS, id);
    var published = item.get(CONTENT_ITEMS.PUBLISHED_AT);
    if (!item.get(CONTENT_ITEMS.IS_ACTIVE) || published == null || published.isAfter(OffsetDateTime.now(clock)))
      throw BusinessException.conflict("Konten harus aktif dan sudah dipublikasikan.");
    return Map.of("newDeliveries", content.distribute(id));
  }

  public List<AdminRecordResponse> deliveries(UUID actor, UUID id, int offset, int limit) {
    access.require(actor); rows.get(CONTENT_ITEMS, id);
    return content.deliveries(id, offset, limit);
  }

  public List<AdminRecordResponse> mine(UUID actor, int offset, int limit) {
    users.requireActive(actor);
    return content.mine(actor, OffsetDateTime.now(clock), offset, limit);
  }

  public void read(UUID actor, UUID id) {
    users.requireActive(actor);
    if (!content.markRead(actor, id, OffsetDateTime.now(clock)))
      throw BusinessException.notFound("Konten belum didistribusikan ke pengguna ini.");
  }
}
