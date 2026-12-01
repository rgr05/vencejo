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

    /**
     * Pedidos enviados hace más de X por la distribuidora SIMULADA: ya los ha "entregado".
     * Los del portal no: esos los recibe la tienda cuando llega de verdad la mercancía.
     */
    List<Pedido> findByEstadoAndViaPortalFalseAndEnviadoEnBefore(EstadoPedido estado, LocalDateTime limite);

    /** Los pedidos que ve una distribuidora en su portal: solo los suyos y solo los que pasaron por el portal. */
    @Query("""
            select p from Pedido p join fetch p.distribuidora
            where p.distribuidora.id = :distribuidoraId and p.viaPortal = true
            order by p.creadoEn desc, p.id desc
            """)
    List<Pedido> delPortal(Long distribuidoraId, Pageable pagina);

    /** Un pedido concreto, pero SOLO si es de esa distribuidora (así una no puede ver los de otra). */
    Optional<Pedido> findByIdAndDistribuidoraIdAndViaPortalTrue(Long id, Long distribuidoraId);

    /** ¿Tiene la distribuidora pedidos a medias en el portal? (no se le puede quitar el acceso entonces) */
    @Query("""
            select count(p) from Pedido p
            where p.distribuidora.id = :distribuidoraId and p.viaPortal = true
              and p.estado in (com.vencejo.pedido.EstadoPedido.APROBADO, com.vencejo.pedido.EstadoPedido.CONFIRMADO)
            """)
    long pendientesEnPortal(Long distribuidoraId);

    /** Productos que ya van en un pedido abierto: el agente no debe pedirlos otra vez. */
    @Query("""
            select distinct l.producto.id from LineaPedido l
            where l.pedido.estado in (com.vencejo.pedido.EstadoPedido.BORRADOR,
                                      com.vencejo.pedido.EstadoPedido.APROBADO,
                                      com.vencejo.pedido.EstadoPedido.CONFIRMADO,
                                      com.vencejo.pedido.EstadoPedido.ENVIADO)
              and l.cantidad > 0
            """)
    Set<Long> productosEnPedidosAbiertos();

    /**
     * Productos que rechazaste hace poco: el agente respeta tu decisión durante un tiempo.
     * Si quien rechazó fue la distribuidora (no tenía existencias), el agente sí vuelve a proponerlos.
     */
    @Query("""
            select distinct l.producto.id from LineaPedido l
            where l.pedido.estado = com.vencejo.pedido.EstadoPedido.RECHAZADO and l.pedido.rechazadoEn > :desde
              and (l.pedido.rechazadoPor is null or l.pedido.rechazadoPor = com.vencejo.pedido.QuienRechaza.TIENDA)
            """)
    Set<Long> productosRechazadosDesde(LocalDateTime desde);
}
