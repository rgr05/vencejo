package com.vencejo.onboarding;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import javax.sql.DataSource;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DataSourceUtils;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.vencejo.comun.NoEncontradoException;
import com.vencejo.comun.ReglaNegocioException;
import com.vencejo.onboarding.LectorCsvProductos.Fila;
import com.vencejo.onboarding.OnboardingDtos.AsignacionCatalogo;
import com.vencejo.onboarding.OnboardingDtos.DatosTienda;
import com.vencejo.onboarding.OnboardingDtos.NuevaDistribuidora;
import com.vencejo.onboarding.OnboardingDtos.ResultadoImportacion;
import com.vencejo.onboarding.OnboardingDtos.Tienda;
import com.vencejo.onboarding.OnboardingDtos.Umbral;
import com.vencejo.producto.ProductoDtos.CrearProductoRequest;
import com.vencejo.prevision.PrevisionService;
import com.vencejo.producto.ProductoService;

/**
 * Todo lo que hace falta para que un cliente nuevo deje su tienda lista en unos minutos:
 * datos de la tienda, empezar de cero (o con el ejemplo), importar productos, fijar mínimos,
 * dar de alta distribuidoras y decir quién vende cada producto.
 *
 * Usa SQL directo (JdbcClient) porque son operaciones "en bloque" y así se ve claro qué se escribe.
 */
@Service
public class OnboardingService {

    /** Cuánto texto aceptamos al importar. El filtro de la demo ya corta las peticiones de más de 64 KB. */
    static final int MAX_CARACTERES_CSV = 64 * 1024;

    private final JdbcClient jdbc;
    private final DataSource dataSource;
    private final ProductoService productoService;
    private final PrevisionService prevision;
    private final boolean permitirReinicio;
    private final long maxProductos;

    public OnboardingService(JdbcClient jdbc, DataSource dataSource, ProductoService productoService,
                             PrevisionService prevision,
                             @Value("${vencejo.onboarding.permitir-reinicio:false}") boolean permitirReinicio,
                             @Value("${vencejo.demo.max-productos:1000}") long maxProductos) {
        this.jdbc = jdbc;
        this.dataSource = dataSource;
        this.productoService = productoService;
        this.prevision = prevision;
        this.permitirReinicio = permitirReinicio;
        this.maxProductos = maxProductos;
    }

    // ---------- La tienda ----------

    @Transactional(readOnly = true)
    public Tienda tienda() {
        Tienda.Datos datos = jdbc.sql("""
                SELECT nombre, tipo_negocio, ciudad, responsable, email, es_demo, onboarding_completado
                FROM tienda WHERE id = 1
                """).query(Tienda.Datos.class).single();
        Tienda.Progreso progreso = jdbc.sql("""
                SELECT (SELECT count(*) FROM producto)                                   AS productos,
                       (SELECT count(*) FROM producto WHERE stock_minimo > 0)            AS con_minimo,
                       (SELECT count(*) FROM distribuidora WHERE activa)                  AS distribuidoras,
                       (SELECT count(DISTINCT producto_id) FROM catalogo_distribuidora)  AS con_distribuidora,
                       (SELECT count(*) FROM v_stock_bajo)                                AS en_stock_bajo,
                       (SELECT count(*) FROM pedido)                                      AS pedidos
                """).query(Tienda.Progreso.class).single();
        return new Tienda(datos, progreso, permitirReinicio);
    }

    @Transactional
    public Tienda guardarDatos(DatosTienda d) {
        jdbc.sql("""
                UPDATE tienda SET nombre = :nombre, tipo_negocio = :tipo, ciudad = :ciudad,
                                  responsable = :responsable, email = :email
                WHERE id = 1
                """)
                .param("nombre", d.nombre().trim())
                .param("tipo", vacioANull(d.tipoNegocio()))
                .param("ciudad", vacioANull(d.ciudad()))
                .param("responsable", vacioANull(d.responsable()))
                .param("email", vacioANull(d.email()))
                .update();
        return tienda();
    }

    /**
     * Borra los datos actuales y deja la tienda lista para empezar.
     * Con {@code ejemplo = true} vuelve a cargar la ferretería de la demo (el mismo SQL de la migración V2).
     */
    @Transactional
    public Tienda empezar(boolean ejemplo, DatosTienda datos) {
        if (!permitirReinicio) {
            throw new ReglaNegocioException("En esta instalación no se permite borrar los datos para empezar de cero");
        }
        // TRUNCATE vacía las tablas de golpe; RESTART IDENTITY hace que los id vuelvan a empezar en 1.
        // En PostgreSQL es transaccional: si algo falla después, se deshace también.
        jdbc.sql("TRUNCATE movimiento, linea_pedido, pedido, catalogo_distribuidora, producto, distribuidora RESTART IDENTITY")
                .update();
        // La previsión por temporada guarda en memoria las ventas de la tienda anterior: al confirmar, se olvidan
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                prevision.olvidarHistorial();
            }
        });

        if (ejemplo) {
            Connection conexion = DataSourceUtils.getConnection(dataSource); // la de esta transacción
            ScriptUtils.executeSqlScript(conexion, new ClassPathResource("db/migration/V2__datos_ferreteria.sql"));
            // Lo mismo que hace V3 para que el agente tenga que elegir distribuidora en la demo
            jdbc.sql("UPDATE producto SET distribuidora_preferida_id = NULL WHERE sku IN ('SIL-BL', 'PIL-AA')").update();
            // Los datos de ejemplo de migraciones posteriores: códigos de barras (solo su UPDATE, no el ALTER)
            // y el historial de ventas por temporada (su script solo inserta datos si la tienda no tiene historial)
            ScriptUtils.executeSqlScript(conexion, soloDesde("db/migration/V20261201_1__codigo_barras.sql",
                    "UPDATE producto p SET codigo_barras"));
            ScriptUtils.executeSqlScript(conexion, new ClassPathResource("db/migration/V20261201_2__prevision_demanda.sql"));
            jdbc.sql("""
                    UPDATE tienda SET nombre = 'Ferretería El Tornillo', tipo_negocio = 'Ferretería', ciudad = NULL,
                                      responsable = NULL, email = NULL, es_demo = TRUE, onboarding_completado = FALSE
                    WHERE id = 1
                    """).update();
            return tienda();
        }

        jdbc.sql("UPDATE tienda SET es_demo = FALSE, onboarding_completado = FALSE, creada_en = now() WHERE id = 1")
                .update();
        return guardarDatos(datos);
    }

    @Transactional
    public Tienda completar() {
        jdbc.sql("UPDATE tienda SET onboarding_completado = TRUE WHERE id = 1").update();
        return tienda();
    }

    // ---------- Productos desde CSV / Excel ----------

    /**
     * Lee el CSV y comprueba cada fila. Si {@code confirmar} es false solo devuelve la vista previa;
     * si es true crea los productos válidos (y las distribuidoras que aparezcan por su nombre).
     */
    @Transactional
    public ResultadoImportacion importar(String csv, boolean confirmar) {
        if (csv != null && csv.length() > MAX_CARACTERES_CSV) {
            throw new IllegalArgumentException("El archivo es demasiado grande: divídelo en varios de unos 500 productos");
        }
        LectorCsvProductos.Resultado lectura = LectorCsvProductos.leer(csv);
        List<Fila> filas = completarSkus(lectura.filas());

        int validas = (int) filas.stream().filter(Fila::valida).count();
        if (!confirmar) {
            return new ResultadoImportacion(filas, lectura.columnasReconocidas(), lectura.columnasIgnoradas(),
                    validas, filas.size() - validas, 0, List.of());
        }

        long actuales = jdbc.sql("SELECT count(*) FROM producto").query(Long.class).single();
        if (actuales + validas > maxProductos) {
            throw new ReglaNegocioException("Con estos " + validas + " tendrías " + (actuales + validas)
                    + " productos y el máximo es " + maxProductos);
        }
        Map<String, Long> distribuidoras = distribuidorasPorNombre();
        List<String> distribuidorasNuevas = new ArrayList<>();
        int creados = 0;
        for (Fila f : filas) {
            if (!f.valida()) {
                continue;
            }
            Long distribuidoraId = null;
            if (f.distribuidora() != null) {
                String clave = f.distribuidora().toLowerCase(Locale.ROOT);
                distribuidoraId = distribuidoras.get(clave);
                if (distribuidoraId == null) {
                    distribuidoraId = crearDistribuidora(new NuevaDistribuidora(
                            f.distribuidora(), null, null, BigDecimal.ZERO, 2));
                    distribuidoras.put(clave, distribuidoraId);
                    distribuidorasNuevas.add(f.distribuidora());
                }
            }
            int minimo = f.minimo() == null ? 0 : f.minimo();
            int objetivo = f.objetivo() == null ? 0 : f.objetivo();
            Long productoId = productoService.crear(new CrearProductoRequest(f.sku(), f.nombre(), f.categoria(),
                    f.unidad(), f.stock(), minimo, objetivo, distribuidoraId, null)).getId();
            if (distribuidoraId != null) {
                guardarOferta(distribuidoraId, productoId, f.precio(), f.lote());
            }
            creados++;
        }
        return new ResultadoImportacion(filas, lectura.columnasReconocidas(), lectura.columnasIgnoradas(),
                validas, filas.size() - validas, creados, distribuidorasNuevas);
    }

    /** Pone código a las filas que no traen (PRD-0001...) y marca los que ya existen en la tienda. */
    private List<Fila> completarSkus(List<Fila> filas) {
        Set<String> existentes = new HashSet<>(jdbc.sql("SELECT sku FROM producto").query(String.class).list());
        Set<String> usados = new HashSet<>(existentes);
        filas.stream().map(Fila::sku).filter(s -> s != null).forEach(usados::add);

        List<Fila> resultado = new ArrayList<>();
        int contador = 1;
        for (Fila f : filas) {
            if (f.sku() == null) {
                String generado;
                do {
                    generado = String.format("PRD-%04d", contador++);
                } while (usados.contains(generado));
                usados.add(generado);
                f = new Fila(f.linea(), generado, f.nombre(), f.categoria(), f.unidad(), f.stock(), f.minimo(),
                        f.objetivo(), f.distribuidora(), f.precio(), f.lote(), f.errores());
            } else if (existentes.contains(f.sku())) {
                List<String> errores = new ArrayList<>(f.errores());
                errores.add("Ya tienes un producto con el código " + f.sku());
                f = new Fila(f.linea(), f.sku(), f.nombre(), f.categoria(), f.unidad(), f.stock(), f.minimo(),
                        f.objetivo(), f.distribuidora(), f.precio(), f.lote(), List.copyOf(errores));
            }
            resultado.add(f);
        }
        return resultado;
    }

    // ---------- Mínimos y objetivos ----------

    @Transactional
    public int guardarUmbrales(List<Umbral> umbrales) {
        for (Umbral u : umbrales) {
            if (u.stockObjetivo() < u.stockMinimo()) {
                throw new IllegalArgumentException("El objetivo no puede ser menor que el mínimo (producto " + u.productoId() + ")");
            }
            int filas = jdbc.sql("UPDATE producto SET stock_minimo = :min, stock_objetivo = :obj WHERE id = :id")
                    .param("min", u.stockMinimo())
                    .param("obj", u.stockObjetivo())
                    .param("id", u.productoId())
                    .update();
            if (filas == 0) {
                throw new NoEncontradoException("No existe el producto " + u.productoId());
            }
        }
        return umbrales.size();
    }

    // ---------- Distribuidoras y catálogo ----------

    @Transactional
    public Long crearDistribuidora(NuevaDistribuidora d) {
        if (distribuidorasPorNombre().containsKey(d.nombre().trim().toLowerCase(Locale.ROOT))) {
            throw new ReglaNegocioException("Ya tienes una distribuidora llamada " + d.nombre().trim());
        }
        return jdbc.sql("""
                INSERT INTO distribuidora (nombre, email, telefono, pedido_minimo, dias_entrega)
                VALUES (:nombre, :email, :telefono, :minimo, :dias)
                RETURNING id
                """)
                .param("nombre", d.nombre().trim())
                .param("email", vacioANull(d.email()))
                .param("telefono", vacioANull(d.telefono()))
                .param("minimo", d.pedidoMinimo() == null ? BigDecimal.ZERO : d.pedidoMinimo())
                .param("dias", d.diasEntrega())
                .query(Long.class)
                .single();
    }

    /** Quién vende cada producto, a qué precio y en qué lotes. La distribuidora elegida pasa a ser la preferida. */
    @Transactional
    public int asignarCatalogo(List<AsignacionCatalogo> asignaciones) {
        for (AsignacionCatalogo a : asignaciones) {
            guardarOferta(a.distribuidoraId(), a.productoId(), a.precioUnitario(), a.unidadesPorLote());
            jdbc.sql("UPDATE producto SET distribuidora_preferida_id = :dist WHERE id = :prod")
                    .param("dist", a.distribuidoraId())
                    .param("prod", a.productoId())
                    .update();
        }
        return asignaciones.size();
    }

    private void guardarOferta(Long distribuidoraId, Long productoId, BigDecimal precio, int lote) {
        // "Upsert": si ya existe la pareja (distribuidora, producto) se actualiza en vez de fallar
        jdbc.sql("""
                INSERT INTO catalogo_distribuidora (distribuidora_id, producto_id, precio_unitario, unidades_por_lote)
                VALUES (:dist, :prod, :precio, :lote)
                ON CONFLICT (distribuidora_id, producto_id)
                DO UPDATE SET precio_unitario = EXCLUDED.precio_unitario, unidades_por_lote = EXCLUDED.unidades_por_lote
                """)
                .param("dist", distribuidoraId)
                .param("prod", productoId)
                .param("precio", precio)
                .param("lote", lote)
                .update();
    }

    private Map<String, Long> distribuidorasPorNombre() {
        Map<String, Long> mapa = new HashMap<>();
        jdbc.sql("SELECT id, nombre FROM distribuidora")
                .query((rs, n) -> Map.entry(rs.getString("nombre").toLowerCase(Locale.ROOT), rs.getLong("id")))
                .list()
                .forEach(e -> mapa.put(e.getKey(), e.getValue()));
        return mapa;
    }

    /** La parte de un script SQL que empieza en {@code marca}: para reutilizar datos sin repetir sus ALTER TABLE. */
    private static Resource soloDesde(String ruta, String marca) {
        try {
            String sql = new ClassPathResource(ruta).getContentAsString(StandardCharsets.UTF_8);
            int inicio = sql.indexOf(marca);
            if (inicio < 0) {
                throw new IllegalStateException("No encuentro «" + marca + "» en " + ruta);
            }
            return new ByteArrayResource(sql.substring(inicio).getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static String vacioANull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
