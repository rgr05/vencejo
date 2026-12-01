package com.vencejo.prevision;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Lecturas para la predicción, con SQL directo (JdbcClient).
 *
 * Eficiencia: PostgreSQL agrupa las ventas por producto y mes y devuelve como mucho 24 filas por producto,
 * en vez de traer miles de movimientos a Java. La consulta usa el índice parcial idx_movimiento_salidas
 * (solo SALIDAS, con la cantidad incluida), así que ni siquiera tiene que leer la tabla.
 */
@Repository
public class PrevisionRepository {

    private final JdbcClient jdbc;

    public PrevisionRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Un producto con los datos que necesita la predicción. */
    public record ProductoPrevision(Long id, String sku, String nombre, String categoria, String unidad,
                                    int stockActual, int stockMinimo, int stockObjetivo,
                                    Long distribuidoraPreferidaId, int diasEntrega) {}

    /**
     * Días de entrega: los de la distribuidora preferida; si no tiene, la entrega más rápida de las que lo venden;
     * si nadie lo vende, 2 días.
     */
    public List<ProductoPrevision> productos() {
        return jdbc.sql("""
                SELECT p.id, p.sku, p.nombre, p.categoria, p.unidad, p.stock_actual, p.stock_minimo, p.stock_objetivo,
                       p.distribuidora_preferida_id,
                       COALESCE(d.dias_entrega,
                                (SELECT min(d2.dias_entrega)
                                 FROM catalogo_distribuidora c JOIN distribuidora d2 ON d2.id = c.distribuidora_id
                                 WHERE c.producto_id = p.id AND d2.activa),
                                2) AS dias_entrega
                FROM producto p
                LEFT JOIN distribuidora d ON d.id = p.distribuidora_preferida_id AND d.activa
                ORDER BY p.categoria NULLS LAST, p.nombre
                """)
                .query(ProductoPrevision.class)
                .list();
    }

    /** Unidades vendidas por producto y mes, entre [desde, hasta). */
    public Map<Long, Map<YearMonth, Integer>> ventasPorMes(YearMonth desde, YearMonth hasta) {
        Map<Long, Map<YearMonth, Integer>> resultado = new HashMap<>();
        jdbc.sql("""
                SELECT producto_id, date_trunc('month', creado_en) AS mes, sum(cantidad) AS unidades
                FROM movimiento
                WHERE tipo = 'SALIDA' AND creado_en >= :desde AND creado_en < :hasta
                GROUP BY producto_id, date_trunc('month', creado_en)
                """)
                .param("desde", inicio(desde))
                .param("hasta", inicio(hasta))
                .query(rs -> {
                    YearMonth mes = YearMonth.from(rs.getTimestamp("mes").toLocalDateTime());
                    resultado.computeIfAbsent(rs.getLong("producto_id"), k -> new HashMap<>())
                            .put(mes, (int) Math.min(Integer.MAX_VALUE, rs.getLong("unidades")));
                });
        return resultado;
    }

    /**
     * Mes del primer movimiento de cada producto (para no contar como "cero ventas" los meses en los que
     * el producto aún no existía). Usa el índice (producto_id, creado_en).
     */
    public Map<Long, YearMonth> primerMovimiento() {
        Map<Long, YearMonth> resultado = new HashMap<>();
        jdbc.sql("SELECT producto_id, min(creado_en) AS primero FROM movimiento GROUP BY producto_id")
                .query(rs -> {
                    resultado.put(rs.getLong("producto_id"), YearMonth.from(rs.getTimestamp("primero").toLocalDateTime()));
                });
        return resultado;
    }

    private static Timestamp inicio(YearMonth mes) {
        return Timestamp.valueOf(LocalDate.of(mes.getYear(), mes.getMonth(), 1).atStartOfDay());
    }
}
