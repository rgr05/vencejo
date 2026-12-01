package com.vencejo.portal;

import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vencejo.comun.NoEncontradoException;
import com.vencejo.comun.ReglaNegocioException;
import com.vencejo.distribuidora.CatalogoRepository;
import com.vencejo.distribuidora.CatalogoRepository.ClaveOferta;
import com.vencejo.distribuidora.Distribuidora;
import com.vencejo.distribuidora.DistribuidoraRepository;
import com.vencejo.distribuidora.DistribuidoraSimulada;
import com.vencejo.pedido.LineaPedido;
import com.vencejo.pedido.Pedido;
import com.vencejo.pedido.PedidoRepository;
import com.vencejo.portal.PortalDtos.CambioServido;
import com.vencejo.portal.PortalDtos.ConfirmarRequest;
import com.vencejo.portal.PortalDtos.EnlaceNuevo;
import com.vencejo.portal.PortalDtos.LineaPortal;
import com.vencejo.portal.PortalDtos.PedidoPortal;
import com.vencejo.portal.PortalDtos.PortalResponse;

/**
 * El portal de las distribuidoras: cada una ve y gestiona SOLO sus pedidos.
 *
 * Regla de oro del aislamiento: todo empieza por autenticar(secreto), que devuelve LA distribuidora dueña
 * del enlace, y cada consulta filtra por su id. Un pedido de otra distribuidora responde "no existe",
 * igual que uno inventado, para no revelar ni siquiera que existe.
 */
@Service
public class PortalService {

    private static final Logger log = LoggerFactory.getLogger(PortalService.class);
    /** El portal enseña los pedidos más recientes; con 100 sobra para el día a día. */
    static final int MAX_PEDIDOS_PORTAL = 100;

    private final DistribuidoraRepository distribuidoras;
    private final PedidoRepository pedidos;
    private final CatalogoRepository catalogo;
    private final String nombreTienda;
    private final JdbcClient jdbc;

    public PortalService(DistribuidoraRepository distribuidoras, PedidoRepository pedidos, CatalogoRepository catalogo,
                         JdbcClient jdbc,
                         @Value("${vencejo.tienda.nombre:Ferretería El Tornillo}") String nombreTienda) {
        this.distribuidoras = distribuidoras;
        this.pedidos = pedidos;
        this.catalogo = catalogo;
        this.nombreTienda = nombreTienda;
        this.jdbc = jdbc;
    }

    // ---- Lado de la distribuidora (entra con su enlace) -------------------------------------------------

    @Transactional(readOnly = true)
    public PortalResponse portada(String secreto) {
        Distribuidora d = autenticar(secreto);
        List<Pedido> lista = pedidos.delPortal(d.getId(), PageRequest.of(0, MAX_PEDIDOS_PORTAL));
        Map<ClaveOferta, Integer> lotes = catalogo.lotesDe(List.of(d.getId()));
        return new PortalResponse(d.getNombre(), nombreDeLaTienda(), d.getDiasEntrega(),
                lista.stream().map(p -> aRespuesta(p, lotes)).toList());
    }

    @Transactional
    public PedidoPortal confirmar(String secreto, Long pedidoId, ConfirmarRequest req) {
        Distribuidora d = autenticar(secreto);
        Pedido pedido = buscar(d, pedidoId);
        List<CambioServido> cambios = req.cambios() == null ? List.of() : req.cambios();
        for (CambioServido cambio : cambios) {
            pedido.ajustarCantidadServida(cambio.lineaId(), cambio.cantidad());
        }
        String referencia = limpiar(req.referencia());
        if (referencia == null) {
            referencia = DistribuidoraSimulada.iniciales(d.getNombre()) + "-" + pedido.getId();
        }
        pedido.confirmarPorDistribuidora(referencia, limpiar(req.nota()));
        log.info("Portal: «{}» confirma el pedido {} ({} cambios de cantidad)", d.getNombre(), pedidoId, cambios.size());
        return aRespuesta(pedido);
    }

    @Transactional
    public PedidoPortal rechazar(String secreto, Long pedidoId, String motivo) {
        Distribuidora d = autenticar(secreto);
        Pedido pedido = buscar(d, pedidoId);
        String limpio = limpiar(motivo);
        if (limpio == null) {
            throw new ReglaNegocioException("Cuéntale a la tienda por qué no puedes servirlo");
        }
        pedido.rechazarPorDistribuidora(limpio);
        log.info("Portal: «{}» rechaza el pedido {}", d.getNombre(), pedidoId);
        return aRespuesta(pedido);
    }

    @Transactional
    public PedidoPortal marcarEnviado(String secreto, Long pedidoId) {
        Distribuidora d = autenticar(secreto);
        Pedido pedido = buscar(d, pedidoId);
        pedido.marcarEnviadoPorDistribuidora();
        log.info("Portal: «{}» envía el pedido {}", d.getNombre(), pedidoId);
        return aRespuesta(pedido);
    }

    // ---- Lado de la tienda (protegido como el resto de la app) ------------------------------------------

    /** Activa el portal con un enlace nuevo. Si ya tenía uno, el anterior deja de funcionar al momento. */
    @Transactional
    public EnlaceNuevo crearEnlace(Long distribuidoraId) {
        Distribuidora d = distribuidoras.findById(distribuidoraId)
                .orElseThrow(() -> new NoEncontradoException("No existe la distribuidora " + distribuidoraId));
        if (!d.isActiva()) {
            throw new ReglaNegocioException(d.getNombre() + " está dada de baja");
        }
        String secreto = EnlacePortal.nuevoSecreto();
        d.activarPortal(EnlacePortal.huella(secreto));
        log.info("Portal: enlace nuevo para «{}»", d.getNombre());
        return new EnlaceNuevo(secreto, d.getPortalEnlaceCreadoEn());
    }

    /** Vuelve a la distribuidora simulada. No se permite con pedidos a medias: se quedarían sin atender. */
    @Transactional
    public void desactivar(Long distribuidoraId) {
        Distribuidora d = distribuidoras.findById(distribuidoraId)
                .orElseThrow(() -> new NoEncontradoException("No existe la distribuidora " + distribuidoraId));
        long pendientes = pedidos.pendientesEnPortal(distribuidoraId);
        if (pendientes > 0) {
            throw new ReglaNegocioException(d.getNombre() + " tiene " + pendientes
                    + (pendientes == 1 ? " pedido" : " pedidos")
                    + " por confirmar o enviar en su portal. Espera a que los atienda antes de quitarle el acceso.");
        }
        d.desactivarPortal();
        log.info("Portal: desactivado para «{}»", d.getNombre());
    }

    // ---- Auxiliares --------------------------------------------------------------------------------------

    private Distribuidora autenticar(String secreto) {
        if (!EnlacePortal.tieneFormatoValido(secreto)) {
            throw new AccesoPortalDenegadoException();
        }
        return distribuidoras.findByPortalTokenHashAndActivaTrue(EnlacePortal.huella(secreto))
                .orElseThrow(AccesoPortalDenegadoException::new);
    }

    private Pedido buscar(Distribuidora d, Long pedidoId) {
        return pedidos.findByIdAndDistribuidoraIdAndViaPortalTrue(pedidoId, d.getId())
                .orElseThrow(() -> new NoEncontradoException("No existe el pedido " + pedidoId + " en tu portal"));
    }

    /** Quita espacios sobrantes y caracteres de control (salvo saltos de línea). Vacío = null. */
    static String limpiar(String texto) {
        if (texto == null) {
            return null;
        }
        String limpio = texto.replaceAll("[\\p{Cntrl}&&[^\\n]]", " ").strip();
        return limpio.isEmpty() ? null : limpio;
    }

    private PedidoPortal aRespuesta(Pedido p) {
        return aRespuesta(p, catalogo.lotesDe(List.of(p.getDistribuidora().getId())));
    }

    private static PedidoPortal aRespuesta(Pedido p, Map<ClaveOferta, Integer> lotes) {
        Long distribuidoraId = p.getDistribuidora().getId();
        List<LineaPortal> lineas = p.getLineas().stream().map((LineaPedido l) -> new LineaPortal(
                l.getId(), l.getProducto().getSku(), l.getProducto().getNombre(), l.getProducto().getUnidad(),
                l.getCantidad(), l.getCantidadSolicitada(),
                lotes.getOrDefault(new ClaveOferta(distribuidoraId, l.getProducto().getId()), 1),
                l.getPrecioUnitario(), l.getSubtotal())).toList();
        return new PedidoPortal(p.getId(), p.getEstado(), p.getReferenciaDistribuidora(), p.getNotaDistribuidora(),
                p.getTotal(), p.getAprobadoEn(), p.getConfirmadoEn(), p.getEnviadoEn(), p.getRecibidoEn(),
                p.getRechazadoEn(), lineas);
    }

    /**
     * El nombre que la tienda puso en el asistente de bienvenida (tabla tienda, una sola fila).
     * Si aún no hay fila, el de la configuración (vencejo.tienda.nombre).
     */
    String nombreDeLaTienda() {
        return jdbc.sql("SELECT nombre FROM tienda WHERE id = 1").query(String.class).optional()
                .filter(n -> !n.isBlank())
                .orElse(nombreTienda);
    }
}
