package com.muamalat.mdirect.repository;

import com.muamalat.mdirect.model.LeadComment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface LeadCommentRepository extends JpaRepository<LeadComment, Long> {
    List<LeadComment> findByLeadIdOrderByCreatedAtDesc(Long leadId);
}

