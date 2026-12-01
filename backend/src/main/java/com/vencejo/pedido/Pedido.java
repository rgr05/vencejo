package com.vencejo.pedido;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import com.vencejo.comun.ReglaNegocioException;
import com.vencejo.distribuidora.Distribuidora;
import com.vencejo.producto.Producto;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Version;

/**
 * Un pedido a una distribuidora.
 *
 * Las reglas de los cambios de estado viven AQUÍ, en la propia entidad (p. ej. "solo se aprueba un borrador").
 * Así nadie puede saltárselas desde un controlador o un servicio.
 */
@Entity
public class Pedido {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "distribuidora_id")
    private Distribuidora distribuidora;

    @Enumerated(EnumType.STRING)
    private EstadoPedido estado;

    @Enumerated(EnumType.STRING)
    private OrigenPedido origen;

    @Column(name = "explicacion_agente")
    private String explicacionAgente;

    @Column(name = "redactado_por")
    private String redactadoPor;

    @Column(name = "referencia_distribuidora")
    private String referenciaDistribuidora;

    private BigDecimal total;

    @Column(name = "creado_en")
    private LocalDateTime creadoEn;
    @Column(name = "aprobado_en")
    private LocalDateTime aprobadoEn;
    @Column(name = "enviado_en")
    private LocalDateTime enviadoEn;
    @Column(name = "recibido_en")
    private LocalDateTime recibidoEn;
    @Column(name = "rechazado_en")
    private LocalDateTime rechazadoEn;
    @Column(name = "confirmado_en")
    private LocalDateTime confirmadoEn;

    /** true = este pedido se gestiona en el portal de la distribuidora; false = lo atiende la simulada. */
    @Column(name = "via_portal")
    private boolean viaPortal;

    @Enumerated(EnumType.STRING)
    @Column(name = "rechazado_por")
    private QuienRechaza rechazadoPor;

    /** Lo que la distribuidora le cuenta a la tienda al confirmar, o el motivo si lo rechaza. */
    @Column(name = "nota_distribuidora")
    private String notaDistribuidora;

    /**
     * Bloqueo optimista: Hibernate suma 1 en cada cambio y comprueba que nadie lo cambió entretanto.
     * Si la tienda y la distribuidora guardan el mismo pedido a la vez, el segundo recibe un error
     * en vez de pisar al primero.
     */
    @Version
    private long version;

    /** cascade + orphanRemoval: al guardar el pedido se guardan sus líneas, y si quitas una de la lista se borra. */
    @OneToMany(mappedBy = "pedido", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id")
    private List<LineaPedido> lineas = new ArrayList<>();

    protected Pedido() {
        // requerido por JPA
    }

    public static Pedido borradorDelAgente(Distribuidora distribuidora) {
        Pedido p = new Pedido();
        p.distribuidora = distribuidora;
        p.estado = EstadoPedido.BORRADOR;
        p.origen = OrigenPedido.AGENTE;
        p.total = BigDecimal.ZERO;
        p.creadoEn = LocalDateTime.now();
        return p;
    }

    public void anadirLinea(Producto producto, int cantidad, BigDecimal precioUnitario) {
        exigirBorrador("añadir líneas");
        boolean repetido = lineas.stream().anyMatch(l -> l.getProducto().getId().equals(producto.getId()));
        if (repetido) {
            throw new ReglaNegocioException(producto.getNombre() + " ya está en el pedido " + id);
        }
        LineaPedido nueva = new LineaPedido(this, producto, cantidad, precioUnitario);
        lineas.add(nueva);
        try {
            recalcularTotal();
        } catch (ReglaNegocioException e) {
            lineas.remove(nueva); // el pedido queda como estaba
            throw e;
        }
    }

    /** Cambia la cantidad de una línea; con 0 la quita del pedido. */
    public void cambiarCantidad(Long lineaId, int cantidad) {
        exigirBorrador("editarlo");
        LineaPedido linea = buscarLinea(lineaId);
        if (cantidad == 0) {
            lineas.remove(linea);
        } else {
            linea.cambiarCantidad(cantidad);
        }
        recalcularTotal();
    }

    public void redactar(String explicacion, String autor) {
        this.explicacionAgente = explicacion;
        this.redactadoPor = autor;
    }

    public void aprobar() {
        exigirBorrador("aprobarlo");
        if (lineas.isEmpty()) {
            throw new ReglaNegocioException("No se puede aprobar un pedido sin líneas");
        }
        estado = EstadoPedido.APROBADO;
        aprobadoEn = LocalDateTime.now();
    }

    /** Al aprobarlo, el pedido queda esperando a que la distribuidora lo confirme en su portal. */
    public void esperarConfirmacionEnPortal() {
        if (estado != EstadoPedido.APROBADO) {
            throw new ReglaNegocioException("Solo se envían al portal pedidos aprobados");
        }
        viaPortal = true;
    }

    /** Distribuidora simulada: acepta el pedido al instante y lo pone en camino. */
    public void marcarEnviado(String referencia) {
        if (estado != EstadoPedido.APROBADO || viaPortal) {
            throw new ReglaNegocioException("Solo se envían pedidos aprobados");
        }
        estado = EstadoPedido.ENVIADO;
        referenciaDistribuidora = referencia;
        enviadoEn = LocalDateTime.now();
    }

    // ---- Lo que hace la distribuidora desde su portal --------------------------------------------------

    /**
     * La distribuidora sirve otra cantidad de una línea (solo menos o igual que lo pedido; 0 = no tiene).
     * Se guarda lo que pidió la tienda para que vea la diferencia.
     */
    public void ajustarCantidadServida(Long lineaId, int cantidad) {
        exigirPendienteDeConfirmar();
        buscarLinea(lineaId).ajustarServida(cantidad);
        recalcularTotal();
    }

    public void confirmarPorDistribuidora(String referencia, String nota) {
        exigirPendienteDeConfirmar();
        if (lineas.stream().allMatch(l -> l.getCantidad() == 0)) {
            throw new ReglaNegocioException("Si no puedes servir ningún producto, pulsa «No puedo servirlo»");
        }
        estado = EstadoPedido.CONFIRMADO;
        referenciaDistribuidora = referencia;
        notaDistribuidora = nota;
        confirmadoEn = LocalDateTime.now();
    }

    public void rechazarPorDistribuidora(String motivo) {
        exigirPendienteDeConfirmar();
        estado = EstadoPedido.RECHAZADO;
        rechazadoPor = QuienRechaza.DISTRIBUIDORA;
        notaDistribuidora = motivo;
        rechazadoEn = LocalDateTime.now();
    }

    public void marcarEnviadoPorDistribuidora() {
        if (!viaPortal || estado != EstadoPedido.CONFIRMADO) {
            throw new ReglaNegocioException("Primero hay que confirmar el pedido; después se marca como enviado");
        }
        estado = EstadoPedido.ENVIADO;
        enviadoEn = LocalDateTime.now();
    }

    public void marcarRecibido() {
        if (estado != EstadoPedido.ENVIADO) {
            throw new ReglaNegocioException("Solo se reciben pedidos enviados");
        }
        estado = EstadoPedido.RECIBIDO;
        recibidoEn = LocalDateTime.now();
    }

    /**
     * La tienda descarta un borrador del agente, o cancela un pedido del portal que la distribuidora
     * aún no ha enviado (aprobado o confirmado). Sin esto, si la distribuidora no responde nunca,
     * el pedido se quedaba atascado: no se podía cancelar ni desactivar el portal, y el agente dejaba
     * de reponer esos productos. Una vez enviado ya no se cancela: la mercancía está en camino.
     */
    public void rechazar() {
        boolean portalSinEnviar = viaPortal
                && (estado == EstadoPedido.APROBADO || estado == EstadoPedido.CONFIRMADO);
        if (!portalSinEnviar) {
            exigirBorrador("rechazarlo");
        }
        estado = EstadoPedido.RECHAZADO;
        rechazadoPor = QuienRechaza.TIENDA;
        rechazadoEn = LocalDateTime.now();
    }

    /** ¿Llega el pedido al importe mínimo que exige la distribuidora? */
    public boolean llegaAlPedidoMinimo() {
        return total.compareTo(distribuidora.getPedidoMinimo()) >= 0;
    }

    /** Lo más que cabe en la columna total, NUMERIC(10,2). Por encima, la base de datos rechaza el pedido. */
    static final BigDecimal MAX_TOTAL = new BigDecimal("99999999.99");

    private void recalcularTotal() {
        BigDecimal nuevo = lineas.stream().map(LineaPedido::getSubtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (nuevo.compareTo(MAX_TOTAL) > 0) {
            // Avisamos aquí con un mensaje claro en vez de dejar que falle al guardar con un error de la base de datos
            throw new ReglaNegocioException("El pedido saldría por más de 99.999.999,99 €. "
                    + "Revisa las cantidades, el stock objetivo o el precio de la distribuidora.");
        }
        total = nuevo;
    }

    private void exigirPendienteDeConfirmar() {
        if (!viaPortal || estado != EstadoPedido.APROBADO) {
            throw new ReglaNegocioException("Este pedido ya está " + estado.name().toLowerCase()
                    + ": ya no se puede confirmar, cambiar ni rechazar");
        }
    }

    private LineaPedido buscarLinea(Long lineaId) {
        return lineas.stream().filter(l -> l.getId().equals(lineaId)).findFirst()
                .orElseThrow(() -> new ReglaNegocioException("La línea " + lineaId + " no es de este pedido"));
    }

    private void exigirBorrador(String accion) {
        if (estado != EstadoPedido.BORRADOR) {
            throw new ReglaNegocioException("El pedido " + id + " está " + estado.name().toLowerCase()
                    + ": solo se puede " + accion + " mientras es un borrador");
        }
    }

    public Long getId() { return id; }
    public Distribuidora getDistribuidora() { return distribuidora; }
    public EstadoPedido getEstado() { return estado; }
    public OrigenPedido getOrigen() { return origen; }
    public String getExplicacionAgente() { return explicacionAgente; }
    public String getRedactadoPor() { return redactadoPor; }
    public String getReferenciaDistribuidora() { return referenciaDistribuidora; }
    public BigDecimal getTotal() { return total; }
    public LocalDateTime getCreadoEn() { return creadoEn; }
    public LocalDateTime getAprobadoEn() { return aprobadoEn; }
    public LocalDateTime getEnviadoEn() { return enviadoEn; }
    public LocalDateTime getRecibidoEn() { return recibidoEn; }
    public LocalDateTime getRechazadoEn() { return rechazadoEn; }
    public LocalDateTime getConfirmadoEn() { return confirmadoEn; }
    public boolean isViaPortal() { return viaPortal; }
    public QuienRechaza getRechazadoPor() { return rechazadoPor; }
    public String getNotaDistribuidora() { return notaDistribuidora; }
    public List<LineaPedido> getLineas() { return Collections.unmodifiableList(lineas); }
}
