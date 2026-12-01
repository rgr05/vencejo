package com.vencejo.agente;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import com.vencejo.comun.ReglaNegocioException;
import com.vencejo.agente.PlanificadorReposicion.Eleccion;
import com.vencejo.distribuidora.CatalogoRepository;
import com.vencejo.distribuidora.DistribuidoraRepository;
import com.vencejo.distribuidora.OfertaCatalogo;
import com.vencejo.panel.AvisoRepository;
import com.vencejo.panel.AvisoStock;
import com.vencejo.pedido.EstadoPedido;
import com.vencejo.pedido.OrigenPedido;
import com.vencejo.pedido.Pedido;
import com.vencejo.pedido.PedidoRepository;
import com.vencejo.prevision.CalculadoraPrevision.Cambio;
import com.vencejo.prevision.PrevisionService;
import com.vencejo.prevision.PrevisionService.PrevisionProducto;
import com.vencejo.producto.ProductoRepository;

/**
 * El agente de reposición. Sigue los pasos del documento de la demo:
 *
 *   1. Detecta: lee v_stock_bajo y salta lo que ya está pedido (o lo que rechazaste hace poco).
 *      Con la previsión de temporada activada, también se adelanta a los picos: si para este mes o el siguiente
 *      se espera vender más, usa el mínimo y el objetivo previstos (nunca menos de lo que configuraste tú).
 *   2. Calcula cantidades con reglas (PlanificadorReposicion), sin IA.
 *   3. Elige distribuidora: reglas, y el LLM solo cuando hay dudas.
 *   4. Prepara el borrador, agrupado por distribuidora, con una explicación (LLM o reglas).
 *
 * NUNCA aprueba ni envía nada: eso lo hace una persona desde la pantalla de pedidos.
 */
@Service
public class AgenteReposicion {

    private static final Logger log = LoggerFactory.getLogger(AgenteReposicion.class);

    private final AvisoRepository avisos;
    private final PedidoRepository pedidos;
    private final CatalogoRepository catalogo;
    private final DistribuidoraRepository distribuidoras;
    private final ProductoRepository productos;
    private final AsistenteIA ia;
    private final ClienteOllama ollama;
    private final TransactionTemplate transaccion;
    private final boolean iaActivada;
    private final int horasRespetarRechazo;
    private final PrevisionService prevision;
    private final boolean usarPrevision;
    /** Tiempo máximo que una ejecución dedica a preguntar a Ollama; pasado ese tiempo sigue solo con reglas. */
    private final long presupuestoIaNanos;

    private volatile ResultadoAgente ultimaEjecucion;

    public AgenteReposicion(AvisoRepository avisos, PedidoRepository pedidos, CatalogoRepository catalogo,
                            DistribuidoraRepository distribuidoras, ProductoRepository productos,
                            AsistenteIA ia, ClienteOllama ollama, TransactionTemplate transaccion,
                            @Value("${vencejo.agente.modo:ollama}") String modo,
                            @Value("${vencejo.agente.horas-respetar-rechazo:24}") int horasRespetarRechazo,
                            PrevisionService prevision,
                            @Value("${vencejo.prevision.usar-en-agente:true}") boolean usarPrevision,
                            @Value("${vencejo.agente.ollama.presupuesto-segundos:90}") long presupuestoIaSegundos) {
        this.avisos = avisos;
        this.pedidos = pedidos;
        this.catalogo = catalogo;
        this.distribuidoras = distribuidoras;
        this.productos = productos;
        this.ia = ia;
        this.ollama = ollama;
        this.transaccion = transaccion;
        this.iaActivada = "ollama".equalsIgnoreCase(modo.strip());
        this.horasRespetarRechazo = horasRespetarRechazo;
        this.prevision = prevision;
        this.usarPrevision = usarPrevision;
        this.presupuestoIaNanos = presupuestoIaSegundos * 1_000_000_000L;
    }

    public boolean iaActivada() {
        return iaActivada;
    }

    public ResultadoAgente ultimaEjecucion() {
        return ultimaEjecucion;
    }

    /**
     * "synchronized": si dos disparadores llegan a la vez (una venta y el botón), el segundo espera
     * a que termine el primero. Así nunca se piden dos veces los mismos productos.
     */
    public synchronized ResultadoAgente ejecutar(String disparador) {
        // 1. Detectar
        Map<Long, String> notasTemporada = new HashMap<>();
        List<AvisoStock> enStockBajo = usarPrevision
                ? ajustarPorTemporada(avisos.stockBajo(), notasTemporada)
                : avisos.stockBajo();
        Set<Long> excluidos = new HashSet<>(pedidos.productosEnPedidosAbiertos());
        excluidos.addAll(pedidos.productosRechazadosDesde(LocalDateTime.now().minusHours(horasRespetarRechazo)));
        List<AvisoStock> pendientes = enStockBajo.stream().filter(a -> !excluidos.contains(a.id())).toList();

        // ¿Usamos IA en esta ejecución? Solo si está activada y Ollama responde con el modelo descargado.
        String avisoModo = null;
        boolean usarIA = false;
        if (iaActivada && !pendientes.isEmpty()) {
            ClienteOllama.EstadoOllama estado = ollama.estado();
            usarIA = estado.listo();
            if (!estado.responde()) {
                avisoModo = "Ollama no responde en " + estado.url() + ": he usado solo reglas.";
            } else if (!estado.modeloDescargado()) {
                avisoModo = "Falta el modelo " + estado.modelo() + " (ollama pull " + estado.modelo() + "): he usado solo reglas.";
            }
        } else if (!iaActivada) {
            avisoModo = "El agente está configurado en modo solo reglas.";
        }

        // Con Ollama lento cada pregunta puede tardar hasta el timeout, y hay una por producto dudoso y otra
        // por borrador. Sin tope, una ejecución podía durar muchos minutos y ocupar los hilos de las tareas
        // programadas (p. ej. las entregas). Pasado el presupuesto, el resto se hace solo con reglas.
        long limiteIa = System.nanoTime() + presupuestoIaNanos;
        boolean iaAgotada = false;

        // 2 y 3. Calcular cantidades y elegir distribuidora
        Map<Long, List<OfertaCatalogo>> ofertas = catalogo.ofertasPara(pendientes.stream().map(AvisoStock::id).toList());
        List<String> sinDistribuidora = new ArrayList<>();
        Map<Long, List<LineaPropuesta>> porDistribuidora = new LinkedHashMap<>();
        for (AvisoStock aviso : pendientes) {
            List<OfertaCatalogo> candidatos = ofertas.getOrDefault(aviso.id(), List.of());
            if (candidatos.isEmpty()) {
                sinDistribuidora.add(aviso.nombre());
                continue;
            }
            Eleccion eleccion = PlanificadorReposicion.elegirPorReglas(aviso, candidatos);
            if (usarIA && System.nanoTime() > limiteIa) {
                usarIA = false;
                iaAgotada = true;
            }
            if (eleccion.hayQueDecidir() && usarIA) {
                eleccion = ia.elegirDistribuidora(aviso, candidatos).orElse(eleccion);
            }
            porDistribuidora.computeIfAbsent(eleccion.oferta().distribuidoraId(), k -> new ArrayList<>())
                    .add(LineaPropuesta.de(aviso, eleccion, notasTemporada.get(aviso.id())));
        }

        // 4. Preparar los borradores (uno por distribuidora)
        List<Long> nuevos = new ArrayList<>();
        List<Long> ampliados = new ArrayList<>();
        boolean iaRedactoAlgo = false;
        List<String> fallos = new ArrayList<>();
        int lineasGuardadas = 0;
        for (List<LineaPropuesta> lineas : porDistribuidora.values()) {
            String explicacion = null;
            String autor = "Reglas";
            if (usarIA && System.nanoTime() > limiteIa) {
                usarIA = false;
                iaAgotada = true;
            }
            if (usarIA) {
                explicacion = ia.redactarExplicacion(lineas).orElse(null);
                if (explicacion != null) {
                    autor = ia.autor();
                    iaRedactoAlgo = true;
                }
            }
            // Si el pedido de una distribuidora no se puede guardar (p. ej. un total imposible por un dato mal
            // puesto), seguimos con las demás: antes la excepción cortaba el bucle y nadie más recibía su pedido.
            try {
                guardarBorrador(lineas, explicacion, autor, nuevos, ampliados);
                lineasGuardadas += lineas.size();
            } catch (RuntimeException e) {
                String quien = lineas.get(0).oferta().distribuidoraNombre();
                log.warn("Agente ({}): no he podido guardar el pedido para {}", disparador, quien, e);
                String motivo = e instanceof ReglaNegocioException ? e.getMessage() : "error al guardarlo";
                fallos.add("No he podido preparar el pedido para " + quien + ": " + motivo);
            }
        }
        if (iaAgotada) {
            avisoModo = "Ollama iba muy lento: he terminado esta revisión solo con reglas.";
        }
        if (usarIA && !porDistribuidora.isEmpty() && !iaRedactoAlgo) {
            avisoModo = "Ollama no ha dado una respuesta útil (error, tiempo agotado o texto descartado): he usado las explicaciones de las reglas.";
        }
        if (!fallos.isEmpty()) {
            avisoModo = String.join(" ", avisoModo == null ? fallos : prepend(avisoModo, fallos));
        }

        ResultadoAgente resultado = new ResultadoAgente(disparador, LocalDateTime.now(),
                usarIA ? ia.autor() : "Solo reglas", avisoModo, enStockBajo.size(),
                enStockBajo.size() - pendientes.size(), nuevos, ampliados, lineasGuardadas, sinDistribuidora);
        log.info("Agente ({}): {}", disparador, resultado.resumen());
        ultimaEjecucion = resultado;
        return resultado;
    }

    /**
     * Mezcla los avisos normales con la previsión de temporada:
     * - Productos ya en stock bajo: si la temporada pide más, repone hasta el objetivo previsto.
     * - Productos que aún no han bajado de TU mínimo pero sí del previsto (p. ej. radiadores antes del frío):
     *   se añaden como aviso con el mínimo y el objetivo previstos.
     * Solo actúa ante un PICO de temporada (se espera vender un 25 % más de lo normal) y solo sube números:
     * los demás ajustes, y bajar mínimos, los decide el usuario en la pantalla de Temporada.
     * Si la previsión falla por lo que sea, el agente sigue funcionando con los avisos normales.
     */
    List<AvisoStock> ajustarPorTemporada(List<AvisoStock> avisosNormales, Map<Long, String> notas) {
        Map<Long, PrevisionProducto> previsiones;
        try {
            previsiones = prevision.porProducto();
        } catch (RuntimeException e) {
            log.warn("No se ha podido calcular la previsión de temporada; el agente usa solo tus mínimos", e);
            return avisosNormales;
        }
        List<AvisoStock> resultado = new ArrayList<>(avisosNormales.size());
        Set<Long> yaIncluidos = new HashSet<>();
        for (AvisoStock a : avisosNormales) {
            yaIncluidos.add(a.id());
            PrevisionProducto p = previsiones.get(a.id());
            if (p != null && p.picoTemporada() && p.cambio() == Cambio.SUBIR && p.objetivoSugerido() > a.stockObjetivo()) {
                resultado.add(conNumeros(a, Math.max(a.stockMinimo(), p.minimoSugerido()), p.objetivoSugerido()));
                notas.put(a.id(), p.notaTemporada());
            } else {
                resultado.add(a);
            }
        }
        for (PrevisionProducto p : previsiones.values()) {
            if (!yaIncluidos.contains(p.id()) && p.picoTemporada() && p.cambio() == Cambio.SUBIR
                    && p.minimoSugerido() > p.stockMinimo() && p.stockActual() <= p.minimoSugerido()) {
                int objetivo = Math.max(p.stockObjetivo(), p.objetivoSugerido());
                resultado.add(new AvisoStock(p.id(), p.sku(), p.nombre(), p.categoria(), p.unidad(), p.stockActual(),
                        p.minimoSugerido(), objetivo, objetivo - p.stockActual(), p.distribuidoraPreferidaId()));
                notas.put(p.id(), p.notaTemporada());
            }
        }
        return resultado;
    }

    private static AvisoStock conNumeros(AvisoStock a, int minimo, int objetivo) {
        return new AvisoStock(a.id(), a.sku(), a.nombre(), a.categoria(), a.unidad(), a.stockActual(),
                minimo, objetivo, objetivo - a.stockActual(), a.distribuidoraPreferidaId());
    }

    /**
     * Si ya hay un borrador del agente para esa distribuidora, le añade las líneas; si no, crea uno.
     * Todo en una transacción: o se guarda el pedido entero, o nada.
     *
     * @param explicacionIA el texto del LLM, o null para usar el de las reglas
     */
    private void guardarBorrador(List<LineaPropuesta> lineas, String explicacionIA, String autor,
                                 List<Long> nuevos, List<Long> ampliados) {
        Long distribuidoraId = lineas.get(0).oferta().distribuidoraId();
        transaccion.executeWithoutResult(estado -> {
            Pedido pedido = pedidos.findByDistribuidoraIdAndEstadoAndOrigen(distribuidoraId, EstadoPedido.BORRADOR, OrigenPedido.AGENTE)
                    .orElse(null);
            boolean esNuevo = pedido == null;
            if (esNuevo) {
                pedido = Pedido.borradorDelAgente(distribuidoras.getReferenceById(distribuidoraId));
            }
            for (LineaPropuesta l : lineas) {
                pedido.anadirLinea(productos.getReferenceById(l.aviso().id()), l.cantidad(), l.oferta().precioUnitario());
            }
            String texto;
            if (esNuevo || pedido.getExplicacionAgente() == null) {
                texto = explicacionIA != null ? explicacionIA : Redaccion.explicarPorReglas(lineas);
            } else {
                String anadido = explicacionIA != null ? explicacionIA : Redaccion.detalle(lineas);
                texto = pedido.getExplicacionAgente() + "\n\nAñadido después:\n" + anadido;
            }
            pedido.redactar(texto, autor);
            Pedido guardado = pedidos.save(pedido);
            (esNuevo ? nuevos : ampliados).add(guardado.getId());
        });
    }

    private static List<String> prepend(String primero, List<String> resto) {
        List<String> todo = new ArrayList<>(resto.size() + 1);
        todo.add(primero);
        todo.addAll(resto);
        return todo;
    }
}
