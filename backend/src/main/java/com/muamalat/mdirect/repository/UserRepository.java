package com.muamalat.mdirect.repository;

import com.muamalat.mdirect.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByNik(String nik);
    List<User> findByUplineNikOrderByNikAsc(String uplineNik);
}

