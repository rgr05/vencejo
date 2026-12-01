package com.vencejo.producto;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

public interface ProductoRepository extends JpaRepository<Producto, Long> {

    List<Producto> findAllByOrderByCategoriaAscNombreAsc();

    boolean existsBySku(String sku);

    /**
     * Lee el producto bloqueando su fila hasta que termine la transacción (SELECT ... FOR UPDATE).
     * Así, si dos ventas del mismo producto llegan a la vez, la segunda espera a la primera
     * y nunca se pierde una resta de stock.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Producto p where p.id = :id")
    Optional<Producto> findByIdParaActualizar(Long id);
}
