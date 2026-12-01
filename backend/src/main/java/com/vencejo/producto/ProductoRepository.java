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

    /** Búsqueda al escanear: usa el índice único de codigo_barras, así es instantánea aunque haya miles. */
    Optional<Producto> findByCodigoBarras(String codigoBarras);

    boolean existsByCodigoBarras(String codigoBarras);

    /**
     * Lee el producto bloqueando su fila hasta que termine la transacción (SELECT ... FOR UPDATE).
     * Así, si dos ventas del mismo producto llegan a la vez, la segunda espera a la primera
     * y nunca se pierde una resta de stock.
     *
     * OJO: si el producto ya estaba cargado en la transacción, devuelve esa copia sin releerla.
     * Para cambiar stock no lo uses: StockService.registrar relee la fila con refresh bajo bloqueo.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Producto p where p.id = :id")
    Optional<Producto> findByIdParaActualizar(Long id);
}
