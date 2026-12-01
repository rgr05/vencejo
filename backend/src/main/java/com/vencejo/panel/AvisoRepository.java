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

    public int pedidosPendientesDeAprobar() {
        return jdbc.sql("SELECT count(*) FROM pedido WHERE estado = 'BORRADOR'")
                .query(Integer.class)
                .single();
    }
}
