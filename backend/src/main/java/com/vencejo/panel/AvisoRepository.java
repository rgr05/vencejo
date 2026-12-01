package com.vencejo.panel;

import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Lee la vista SQL v_stock_bajo con JdbcClient (SQL directo, sin JPA).
 * Es un buen ejemplo de que no todo tiene que pasar por entidades: para consultas de lectura,
 * SQL a mano suele ser lo más claro.
 */
@Repository
public class AvisoRepository {

    private final JdbcClient jdbc;

    public AvisoRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<AvisoStock> stockBajo() {
        return jdbc.sql("""
                SELECT id, sku, nombre, categoria, unidad, stock_actual, stock_minimo, stock_objetivo,
                       cantidad_sugerida, distribuidora_preferida_id
                FROM v_stock_bajo
                ORDER BY stock_actual = 0 DESC, (stock_actual::numeric / NULLIF(stock_minimo, 0)) NULLS FIRST, nombre
                """)
                .query(AvisoStock.class)
                .list();
    }

    /** Recuentos del panel calculados por PostgreSQL: no hace falta traer todos los productos a Java. */
    public record Recuento(int total, int bajos, int agotados) {}

    public Recuento contarProductos() {
        return jdbc.sql("""
                SELECT count(*) AS total,
                       count(*) FILTER (WHERE stock_actual <= stock_minimo) AS bajos,
                       count(*) FILTER (WHERE stock_actual = 0) AS agotados
                FROM producto
                """)
                .query(Recuento.class)
                .single();
    }

    /**
     * Salidas y entradas de cada uno de los últimos {@code dias} días (hoy incluido), también los días sin
     * movimientos (a 0). PostgreSQL agrupa y suma: a Java solo llegan {@code dias} filas. Usa el índice
     * idx_movimiento_creado (creado_en DESC), así que no recorre el historial entero.
     */
    public List<ActividadDia> actividad(int dias) {
        return jdbc.sql("""
                WITH m AS (
                    SELECT creado_en::date AS dia,
                           sum(cantidad) FILTER (WHERE tipo = 'SALIDA')  AS salidas,
                           sum(cantidad) FILTER (WHERE tipo = 'ENTRADA') AS entradas
                    FROM movimiento
                    WHERE creado_en >= current_date - (:dias - 1)
                    GROUP BY 1
                )
                SELECT d::date AS dia, COALESCE(m.salidas, 0) AS salidas, COALESCE(m.entradas, 0) AS entradas
                FROM generate_series(current_date - (:dias - 1), current_date, interval '1 day') AS d
                LEFT JOIN m ON m.dia = d::date
                ORDER BY d
                """)
                .param("dias", dias)
                .query(ActividadDia.class)
                .list();
    }

    /** Pedidos aprobados que aún no han llegado a la tienda. */
    public int pedidosEnCamino() {
        return jdbc.sql("SELECT count(*) FROM pedido WHERE estado IN ('APROBADO', 'CONFIRMADO', 'ENVIADO')")
                .query(Integer.class)
                .single();
    }

    public int pedidosPendientesDeAprobar() {
        return jdbc.sql("SELECT count(*) FROM pedido WHERE estado = 'BORRADOR'")
                .query(Integer.class)
                .single();
    }
}
