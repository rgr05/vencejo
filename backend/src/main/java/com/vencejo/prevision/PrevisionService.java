package com.vencejo.prevision;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vencejo.comun.Unidades;
import com.vencejo.prevision.CalculadoraPrevision.Cambio;
import com.vencejo.prevision.CalculadoraPrevision.Parametros;
import com.vencejo.prevision.CalculadoraPrevision.Resultado;
import com.vencejo.prevision.PrevisionRepository.ProductoPrevision;
import com.vencejo.producto.Producto;
import com.vencejo.producto.ProductoRepository;

/**
 * Junta los datos de la base de datos con la CalculadoraPrevision.
 *
 * Eficiencia (Render gratis, 512 MB): la previsión solo usa meses COMPLETOS, así que el historial de ventas
 * agrupado no cambia hasta que empieza un mes nuevo. Se guarda en memoria (unos pocos KB) y se vuelve a leer
 * como mucho una vez por hora o al cambiar de mes. Lo que sí se lee siempre fresco son los productos
 * (stock, mínimo y objetivo), que cambian a menudo y son una consulta pequeña.
 */
@Service
public class PrevisionService {

    /** Lo que la API devuelve de cada producto. */
    public record PrevisionProducto(Long id, String sku, String nombre, String categoria, String unidad,
                                    int stockActual, int stockMinimo, int stockObjetivo, Long distribuidoraPreferidaId,
                                    int diasEntrega, Cambio cambio, int minimoSugerido, int objetivoSugerido,
                                    String mesClave, int ventaPrevistaMes, boolean conTemporada,
                                    int indiceMesClave, List<VentaMes> ultimoAnio, String explicacion) {

        /** Se espera vender al menos un 25 % más que en un mes normal por la temporada (p. ej. radiadores en invierno). */
        public boolean picoTemporada() {
            return conTemporada && indiceMesClave >= 125;
        }

        /** ¿Hay una sugerencia que el usuario pueda aceptar? */
        public boolean tieneSugerencia() {
            return cambio == Cambio.SUBIR || cambio == Cambio.BAJAR;
        }

        /** Frase corta para el agente. Ej.: «Previsión para diciembre: alrededor de 17 ud (el triple que un mes normal).» */
        public String notaTemporada() {
            String base = "Previsión para " + mesClave + ": alrededor de " + Unidades.texto(Math.max(1, ventaPrevistaMes), unidad);
            return picoTemporada()
                    ? base + " (" + CalculadoraPrevision.veces(indiceMesClave / 100.0) + " que un mes normal)."
                    : base + ".";
        }
    }

    /** Ventas de un mes, para el gráfico. mes = "2026-11", etiqueta = "nov". */
    public record VentaMes(String mes, String etiqueta, int unidades) {}

    public record ResultadoAplicar(int aplicadas, List<PrevisionProducto> previsiones) {}

    /** Historial agrupado que se guarda en memoria. */
    private record Instantanea(YearMonth mes, Instant leidaEn, Map<Long, Map<YearMonth, Integer>> ventas,
                               Map<Long, YearMonth> primerMes) {}

    private static final Duration VIGENCIA = Duration.ofHours(1);

    private final PrevisionRepository repository;
    private final ProductoRepository productoRepository;
    private final Parametros parametros;
    private final Clock reloj;
    private volatile Instantanea cache;

    @Autowired
    public PrevisionService(PrevisionRepository repository, ProductoRepository productoRepository,
                            @Value("${vencejo.prevision.dias-seguridad:7}") int diasSeguridad,
                            @Value("${vencejo.prevision.dias-cobertura:14}") int diasCobertura) {
        this(repository, productoRepository, new Parametros(diasSeguridad, diasCobertura), Clock.systemDefaultZone());
    }

    PrevisionService(PrevisionRepository repository, ProductoRepository productoRepository, Parametros parametros, Clock reloj) {
        this.repository = repository;
        this.productoRepository = productoRepository;
        this.parametros = parametros;
        this.reloj = reloj;
    }

    /** Previsión de todos los productos, en el orden del inventario. */
    @Transactional(readOnly = true)
    public List<PrevisionProducto> previsiones() {
        Instantanea historial = historial();
        return repository.productos().stream().map(p -> calcular(p, historial)).toList();
    }

    /** Las mismas previsiones indexadas por id de producto (para el agente). */
    @Transactional(readOnly = true)
    public Map<Long, PrevisionProducto> porProducto() {
        Map<Long, PrevisionProducto> mapa = new LinkedHashMap<>();
        for (PrevisionProducto p : previsiones()) {
            mapa.put(p.id(), p);
        }
        return mapa;
    }

    public int sugerenciasPendientes() {
        return (int) previsiones().stream().filter(PrevisionProducto::tieneSugerencia).count();
    }

    /**
     * Acepta las sugerencias de esos productos: cambia su mínimo y su objetivo.
     *
     * Seguridad: el cliente solo manda QUÉ productos; los números se recalculan aquí. Así nadie puede
     * colar valores inventados por esta vía (para eso está la edición normal del producto, con su validación).
     * Los productos sin sugerencia o inexistentes se ignoran sin error.
     */
    @Transactional
    public ResultadoAplicar aplicar(Collection<Long> productoIds) {
        Set<Long> ids = new LinkedHashSet<>(productoIds);
        Instantanea historial = historial();
        List<ProductoPrevision> datos = repository.productos();
        List<Long> conSugerencia = new ArrayList<>();
        Map<Long, PrevisionProducto> sugerencias = new LinkedHashMap<>();
        for (ProductoPrevision p : datos) {
            if (ids.contains(p.id())) {
                PrevisionProducto prevision = calcular(p, historial);
                if (prevision.tieneSugerencia()) {
                    conSugerencia.add(p.id());
                    sugerencias.put(p.id(), prevision);
                }
            }
        }
        int aplicadas = 0;
        for (Producto producto : productoRepository.findAllById(conSugerencia)) {
            PrevisionProducto s = sugerencias.get(producto.getId());
            producto.actualizarDatos(producto.getNombre(), producto.getCategoria(), producto.getUnidad(),
                    s.minimoSugerido(), s.objetivoSugerido(), producto.getDistribuidoraPreferidaId());
            aplicadas++;
        }
        productoRepository.flush();
        return new ResultadoAplicar(aplicadas, previsiones());
    }

    private PrevisionProducto calcular(ProductoPrevision p, Instantanea historial) {
        Map<YearMonth, Integer> ventas = historial.ventas().getOrDefault(p.id(), Map.of());
        Resultado r = CalculadoraPrevision.calcular(ventas, historial.mes(), historial.primerMes().get(p.id()),
                p.diasEntrega(), p.stockMinimo(), p.stockObjetivo(), parametros);
        List<VentaMes> ultimoAnio = new ArrayList<>(12);
        for (int i = 12; i >= 1; i--) {
            YearMonth m = historial.mes().minusMonths(i);
            String etiqueta = CalculadoraPrevision.nombreMes(m.getMonth()).substring(0, 3);
            ultimoAnio.add(new VentaMes(m.toString(), etiqueta, ventas.getOrDefault(m, 0)));
        }
        return new PrevisionProducto(p.id(), p.sku(), p.nombre(), p.categoria(), p.unidad(),
                p.stockActual(), p.stockMinimo(), p.stockObjetivo(), p.distribuidoraPreferidaId(), p.diasEntrega(),
                r.cambio(), r.minimoSugerido(), r.objetivoSugerido(),
                r.mesClave() == null ? null : CalculadoraPrevision.nombreMes(r.mesClave().getMonth()),
                (int) Math.round(r.ventaPrevistaMes()), r.conTemporada(), (int) Math.round(r.indiceMesClave() * 100),
                ultimoAnio, CalculadoraPrevision.explicar(r, p.unidad(), p.diasEntrega(), parametros));
    }

    /** Lee el historial agrupado de la base de datos solo si ha cambiado el mes o ha pasado una hora. */
    private Instantanea historial() {
        YearMonth mesActual = YearMonth.now(reloj);
        Instant ahora = reloj.instant();
        Instantanea actual = cache;
        if (actual != null && actual.mes().equals(mesActual) && actual.leidaEn().plus(VIGENCIA).isAfter(ahora)) {
            return actual;
        }
        synchronized (this) {
            actual = cache;
            if (actual != null && actual.mes().equals(mesActual) && actual.leidaEn().plus(VIGENCIA).isAfter(ahora)) {
                return actual;
            }
            Instantanea nueva = new Instantanea(mesActual, ahora,
                    repository.ventasPorMes(mesActual.minusMonths(CalculadoraPrevision.MESES_HISTORIAL), mesActual),
                    repository.primerMovimiento());
            cache = nueva;
            return nueva;
        }
    }

    /** Para cuando se importa historial nuevo (p. ej. desde Excel): la próxima lectura irá a la base de datos. */
    public void olvidarHistorial() {
        cache = null;
    }
}
