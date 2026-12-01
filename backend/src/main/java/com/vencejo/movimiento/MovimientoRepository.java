package com.vencejo.movimiento;

import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface MovimientoRepository extends JpaRepository<Movimiento, Long> {

    /** "join fetch" trae el producto en la misma consulta (evita una consulta extra por fila). */
    @Query("select m from Movimiento m join fetch m.producto order by m.creadoEn desc, m.id desc")
    List<Movimiento> recientes(Pageable pagina);

    @Query("select m from Movimiento m join fetch m.producto p where p.id = :productoId order by m.creadoEn desc, m.id desc")
    List<Movimiento> recientesDeProducto(Long productoId, Pageable pagina);
}
