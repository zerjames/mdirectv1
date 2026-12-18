package com.muamalat.mdirect.repository;

import com.muamalat.mdirect.model.LeadActivity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface LeadActivityRepository extends JpaRepository<LeadActivity, Long> {
    // Chronological top-to-bottom (oldest -> newest)
    List<LeadActivity> findByLeadIdOrderByCreatedAtAscLeadActivityIdAsc(Long leadId);
}

