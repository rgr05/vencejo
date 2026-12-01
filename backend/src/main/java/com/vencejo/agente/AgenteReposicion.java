package com.vencejo.agente;

import java.time.LocalDateTime;
import java.util.ArrayList;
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
import com.vencejo.producto.ProductoRepository;

/**
 * El agente de reposición. Sigue los pasos del documento de la demo:
 *
 *   1. Detecta: lee v_stock_bajo y salta lo que ya está pedido (o lo que rechazaste hace poco).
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

    private volatile ResultadoAgente ultimaEjecucion;

    public AgenteReposicion(AvisoRepository avisos, PedidoRepository pedidos, CatalogoRepository catalogo,
                            DistribuidoraRepository distribuidoras, ProductoRepository productos,
                            AsistenteIA ia, ClienteOllama ollama, TransactionTemplate transaccion,
                            @Value("${vencejo.agente.modo:ollama}") String modo,
                            @Value("${vencejo.agente.horas-respetar-rechazo:24}") int horasRespetarRechazo) {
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
        List<AvisoStock> enStockBajo = avisos.stockBajo();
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
            if (eleccion.hayQueDecidir() && usarIA) {
                eleccion = ia.elegirDistribuidora(aviso, candidatos).orElse(eleccion);
            }
            porDistribuidora.computeIfAbsent(eleccion.oferta().distribuidoraId(), k -> new ArrayList<>())
                    .add(LineaPropuesta.de(aviso, eleccion));
        }

        // 4. Preparar los borradores (uno por distribuidora)
        List<Long> nuevos = new ArrayList<>();
        List<Long> ampliados = new ArrayList<>();
        boolean iaRedactoAlgo = false;
        for (List<LineaPropuesta> lineas : porDistribuidora.values()) {
            String explicacion = null;
            String autor = "Reglas";
            if (usarIA) {
                explicacion = ia.redactarExplicacion(lineas).orElse(null);
                if (explicacion != null) {
                    autor = ia.autor();
                    iaRedactoAlgo = true;
                }
            }
            guardarBorrador(lineas, explicacion, autor, nuevos, ampliados);
        }
        if (usarIA && !porDistribuidora.isEmpty() && !iaRedactoAlgo) {
            avisoModo = "Ollama no ha dado una respuesta útil (error, tiempo agotado o texto descartado): he usado las explicaciones de las reglas.";
        }

        int lineas = porDistribuidora.values().stream().mapToInt(List::size).sum();
        ResultadoAgente resultado = new ResultadoAgente(disparador, LocalDateTime.now(),
                usarIA ? ia.autor() : "Solo reglas", avisoModo, enStockBajo.size(),
                enStockBajo.size() - pendientes.size(), nuevos, ampliados, lineas, sinDistribuidora);
        log.info("Agente ({}): {}", disparador, resultado.resumen());
        ultimaEjecucion = resultado;
        return resultado;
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
}
