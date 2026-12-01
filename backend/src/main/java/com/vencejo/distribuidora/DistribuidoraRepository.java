package com.vencejo.distribuidora;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface DistribuidoraRepository extends JpaRepository<Distribuidora, Long> {

    /** Quién es el dueño de un enlace del portal (se busca por su huella, con índice único). */
    Optional<Distribuidora> findByPortalTokenHashAndActivaTrue(String portalTokenHash);
}
