package com.vencejo.pedido;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface PedidoRepository extends JpaRepository<Pedido, Long> {

    @Query("select p from Pedido p join fetch p.distribuidora order by p.creadoEn desc, p.id desc")
    List<Pedido> todosRecientes(Pageable pagina);

    @Query("select p from Pedido p join fetch p.distribuidora where p.estado = :estado order by p.creadoEn desc, p.id desc")
    List<Pedido> porEstado(EstadoPedido estado, Pageable pagina);

    Optional<Pedido> findByDistribuidoraIdAndEstadoAndOrigen(Long distribuidoraId, EstadoPedido estado, OrigenPedido origen);

    /** Pedidos enviados hace más de X: la distribuidora simulada ya los ha "entregado". */
    List<Pedido> findByEstadoAndEnviadoEnBefore(EstadoPedido estado, LocalDateTime limite);

    /** Productos que ya van en un pedido abierto: el agente no debe pedirlos otra vez. */
    @Query("""
            select distinct l.producto.id from LineaPedido l
            where l.pedido.estado in (com.vencejo.pedido.EstadoPedido.BORRADOR,
                                      com.vencejo.pedido.EstadoPedido.APROBADO,
                                      com.vencejo.pedido.EstadoPedido.ENVIADO)
            """)
    Set<Long> productosEnPedidosAbiertos();

    /** Productos que rechazaste hace poco: el agente respeta tu decisión durante un tiempo. */
    @Query("""
            select distinct l.producto.id from LineaPedido l
            where l.pedido.estado = com.vencejo.pedido.EstadoPedido.RECHAZADO and l.pedido.rechazadoEn > :desde
            """)
    Set<Long> productosRechazadosDesde(LocalDateTime desde);
}
