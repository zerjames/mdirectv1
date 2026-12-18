package com.muamalat.mdirect.repository;

import com.muamalat.mdirect.model.Lead;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface LeadRepository extends JpaRepository<Lead, Long> {
    List<Lead> findByOwnerNikOrderByDueDateAscLeadIdDesc(String ownerNik);
    List<Lead> findByOwnerNikInOrderByDueDateAscLeadIdDesc(List<String> ownerNiks);
}

