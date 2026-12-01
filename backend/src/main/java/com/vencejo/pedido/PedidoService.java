package com.vencejo.pedido;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import com.vencejo.comun.NoEncontradoException;
import com.vencejo.comun.ReglaNegocioException;
import com.vencejo.distribuidora.CatalogoRepository;
import com.vencejo.distribuidora.CatalogoRepository.ClaveOferta;
import com.vencejo.distribuidora.DistribuidoraSimulada;
import com.vencejo.distribuidora.OfertaCatalogo;
import com.vencejo.movimiento.StockService;
import com.vencejo.movimiento.TipoMovimiento;
import com.vencejo.pedido.PedidoDtos.CambioLinea;
import com.vencejo.pedido.PedidoDtos.LineaResponse;
import com.vencejo.pedido.PedidoDtos.PedidoResponse;
import com.vencejo.producto.Producto;

/**
 * Lo que puede hacer el usuario con los pedidos: revisarlos, editarlos, aprobarlos o rechazarlos.
 * Y lo que pasa después de aprobar: envío a la distribuidora (simulada) y recepción de la mercancía.
 */
@Service
public class PedidoService {

    private static final Logger log = LoggerFactory.getLogger(PedidoService.class);
    /** La pantalla de pedidos enseña como mucho los más recientes; el historial completo no hace falta. */
    static final int MAX_PEDIDOS_LISTA = 200;

    private final PedidoRepository repository;
    private final CatalogoRepository catalogo;
    private final DistribuidoraSimulada distribuidora;
    private final StockService stockService;
    private final TransactionTemplate transaccion;

    public PedidoService(PedidoRepository repository, CatalogoRepository catalogo, DistribuidoraSimulada distribuidora,
                         StockService stockService, TransactionTemplate transaccion) {
        this.repository = repository;
        this.catalogo = catalogo;
        this.distribuidora = distribuidora;
        this.stockService = stockService;
        this.transaccion = transaccion;
    }

    @Transactional(readOnly = true)
    public List<PedidoResponse> listar(EstadoPedido estado) {
        PageRequest pagina = PageRequest.of(0, MAX_PEDIDOS_LISTA);
        List<Pedido> pedidos = estado == null ? repository.todosRecientes(pagina) : repository.porEstado(estado, pagina);
        // Los lotes de todas las líneas en una consulta, en vez de una por línea
        Map<ClaveOferta, Integer> lotes = catalogo.lotesDe(
                pedidos.stream().map(p -> p.getDistribuidora().getId()).distinct().toList());
        return pedidos.stream().map(p -> aRespuesta(p, lotes)).toList();
    }

    @Transactional(readOnly = true)
    public PedidoResponse obtener(Long id) {
        return aRespuesta(buscar(id));
    }

    /** "Apruebas con o sin cambios": ajustar cantidades antes de aprobar. */
    @Transactional
    public PedidoResponse editarLineas(Long id, List<CambioLinea> cambios) {
        Pedido pedido = buscar(id);
        for (CambioLinea cambio : cambios) {
            if (cambio.cantidad() > 0) {
                exigirMultiploDelLote(pedido, cambio);
            }
            pedido.cambiarCantidad(cambio.lineaId(), cambio.cantidad());
        }
        if (pedido.getLineas().isEmpty()) {
            throw new ReglaNegocioException("Un pedido no puede quedarse sin líneas: si no lo quieres, recházalo");
        }
        return aRespuesta(pedido);
    }

    /**
     * El paso clave: SOLO una persona aprueba. Al aprobar, se envía a la distribuidora:
     * - si usa el portal, el pedido le aparece allí para que lo confirme;
     * - si no, responde la distribuidora simulada al instante (como hasta ahora).
     */
    @Transactional
    public PedidoResponse aprobar(Long id) {
        Pedido pedido = buscar(id);
        pedido.aprobar();
        if (pedido.getDistribuidora().usaPortal()) {
            pedido.esperarConfirmacionEnPortal();
        } else {
            String referencia = distribuidora.recibirPedido(pedido.getId(), pedido.getDistribuidora().getNombre());
            pedido.marcarEnviado(referencia);
        }
        return aRespuesta(pedido);
    }

    /** La tienda confirma que ha llegado un pedido del portal: se da entrada a la mercancía. */
    @Transactional
    public PedidoResponse recibirEnTienda(Long id) {
        Pedido pedido = buscar(id);
        if (!pedido.isViaPortal()) {
            throw new ReglaNegocioException("Este pedido es de la distribuidora simulada: llega solo");
        }
        recibir(pedido);
        return aRespuesta(pedido);
    }

    @Transactional
    public PedidoResponse rechazar(Long id) {
        Pedido pedido = buscar(id);
        pedido.rechazar();
        return aRespuesta(pedido);
    }

    /**
     * Cada pocos segundos mira si la distribuidora simulada ya ha "entregado" algún pedido enviado.
     * Cada pedido se recibe en su propia transacción: si uno falla, los demás siguen.
     */
    @Scheduled(fixedDelayString = "${vencejo.distribuidora-simulada.revisar-cada-ms:3000}")
    public void procesarEntregas() {
        LocalDateTime limite = LocalDateTime.now().minus(distribuidora.tiempoDeEntrega());
        for (Pedido enviado : repository.findByEstadoAndViaPortalFalseAndEnviadoEnBefore(EstadoPedido.ENVIADO, limite)) {
            try {
                transaccion.executeWithoutResult(estado -> recibir(enviado.getId()));
            } catch (RuntimeException e) {
                log.error("No se pudo recibir el pedido {}", enviado.getId(), e);
            }
        }
    }

    void recibir(Long id) {
        recibir(buscar(id));
    }

    /**
     * Llega la mercancía: una ENTRADA por línea (enlazada al pedido) y el stock sube.
     * Las líneas que la distribuidora no pudo servir (cantidad 0) no generan entrada.
     */
    private void recibir(Pedido pedido) {
        pedido.marcarRecibido();
        for (LineaPedido linea : pedido.getLineas()) {
            if (linea.getCantidad() == 0) {
                continue;
            }
            stockService.registrar(linea.getProducto().getId(), TipoMovimiento.ENTRADA, linea.getCantidad(),
                    "Pedido #" + pedido.getId() + " recibido (" + pedido.getReferenciaDistribuidora() + ")",
                    pedido.getId());
        }
        log.info("Pedido {} recibido: {} líneas dadas de entrada", pedido.getId(), pedido.getLineas().size());
    }

    private void exigirMultiploDelLote(Pedido pedido, CambioLinea cambio) {
        LineaPedido linea = pedido.getLineas().stream()
                .filter(l -> l.getId().equals(cambio.lineaId())).findFirst()
                .orElseThrow(() -> new ReglaNegocioException("La línea " + cambio.lineaId() + " no es de este pedido"));
        int lote = loteDe(pedido, linea);
        if (cambio.cantidad() % lote != 0) {
            throw new ReglaNegocioException(pedido.getDistribuidora().getNombre() + " vende "
                    + linea.getProducto().getNombre() + " en lotes de " + lote
                    + ": la cantidad debe ser " + lote + ", " + (2 * lote) + ", " + (3 * lote) + "…");
        }
    }

    private int loteDe(Pedido pedido, LineaPedido linea) {
        return catalogo.oferta(pedido.getDistribuidora().getId(), linea.getProducto().getId())
                .map(OfertaCatalogo::unidadesPorLote)
                .orElse(1);
    }

    private Pedido buscar(Long id) {
        return repository.findById(id).orElseThrow(() -> new NoEncontradoException("No existe el pedido " + id));
    }

    private PedidoResponse aRespuesta(Pedido p) {
        return aRespuesta(p, catalogo.lotesDe(List.of(p.getDistribuidora().getId())));
    }

    private PedidoResponse aRespuesta(Pedido p, Map<ClaveOferta, Integer> lotes) {
        Long distribuidoraId = p.getDistribuidora().getId();
        List<LineaResponse> lineas = p.getLineas().stream().map(l -> {
            Producto prod = l.getProducto();
            int lote = lotes.getOrDefault(new ClaveOferta(distribuidoraId, prod.getId()), 1);
            return new LineaResponse(l.getId(), prod.getId(), prod.getSku(), prod.getNombre(), prod.getUnidad(),
                    l.getCantidad(), l.getCantidadSolicitada(), lote, l.getPrecioUnitario(), l.getSubtotal(),
                    prod.getStockActual(), prod.getStockMinimo(), prod.getStockObjetivo());
        }).toList();
        var d = p.getDistribuidora();
        LocalDateTime entregaPrevista = p.getEnviadoEn() == null ? null
                : p.isViaPortal() ? p.getEnviadoEn().plusDays(d.getDiasEntrega())
                : p.getEnviadoEn().plus(distribuidora.tiempoDeEntrega());
        return new PedidoResponse(p.getId(), d.getId(), d.getNombre(), d.getDiasEntrega(), d.getPedidoMinimo(),
                p.llegaAlPedidoMinimo(), p.getEstado(), p.getOrigen(), p.getExplicacionAgente(), p.getRedactadoPor(),
                p.getReferenciaDistribuidora(), p.getTotal(), p.getCreadoEn(), p.getAprobadoEn(), p.getEnviadoEn(),
                p.getRecibidoEn(), p.getRechazadoEn(), entregaPrevista, p.isViaPortal(), p.getConfirmadoEn(),
                p.getRechazadoPor(), p.getNotaDistribuidora(), lineas);
    }
}
