package com.vencejo.distribuidora;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Consultas al catálogo de las distribuidoras (tabla catalogo_distribuidora), con SQL directo. */
@Repository
public class CatalogoRepository {

    private static final String SELECT_OFERTAS = """
            SELECT c.producto_id, d.id AS distribuidora_id, d.nombre AS distribuidora_nombre,
                   c.precio_unitario, c.unidades_por_lote, d.dias_entrega, d.pedido_minimo
            FROM catalogo_distribuidora c
            JOIN distribuidora d ON d.id = c.distribuidora_id
            WHERE d.activa
            """;

    private final JdbcClient jdbc;

    public CatalogoRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Para cada producto, las distribuidoras activas que lo venden. */
    public Map<Long, List<OfertaCatalogo>> ofertasPara(Collection<Long> productoIds) {
        if (productoIds.isEmpty()) {
            return Map.of();
        }
        return jdbc.sql(SELECT_OFERTAS + " AND c.producto_id IN (:ids) ORDER BY c.precio_unitario")
                .param("ids", productoIds)
                .query(OfertaCatalogo.class)
                .list()
                .stream()
                .collect(Collectors.groupingBy(OfertaCatalogo::productoId));
    }

    /** Clave para buscar el lote de un producto en una distribuidora. */
    public record ClaveOferta(Long distribuidoraId, Long productoId) {}

    /**
     * Tamaño de lote de todos los productos de esas distribuidoras, en una sola consulta.
     * Sirve para pintar una lista de pedidos sin preguntar a la base de datos línea por línea.
     */
    public Map<ClaveOferta, Integer> lotesDe(Collection<Long> distribuidoraIds) {
        if (distribuidoraIds.isEmpty()) {
            return Map.of();
        }
        return jdbc.sql(SELECT_OFERTAS + " AND d.id IN (:ids)")
                .param("ids", distribuidoraIds)
                .query(OfertaCatalogo.class)
                .list()
                .stream()
                .collect(Collectors.toMap(o -> new ClaveOferta(o.distribuidoraId(), o.productoId()),
                        OfertaCatalogo::unidadesPorLote));
    }

    public Optional<OfertaCatalogo> oferta(Long distribuidoraId, Long productoId) {
        return jdbc.sql(SELECT_OFERTAS + " AND d.id = :dist AND c.producto_id = :prod")
                .param("dist", distribuidoraId)
                .param("prod", productoId)
                .query(OfertaCatalogo.class)
                .optional();
    }
}
