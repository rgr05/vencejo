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
        lineas.add(new LineaPedido(this, producto, cantidad, precioUnitario));
        recalcularTotal();
    }

    /** Cambia la cantidad de una línea; con 0 la quita del pedido. */
    public void cambiarCantidad(Long lineaId, int cantidad) {
        exigirBorrador("editarlo");
        LineaPedido linea = lineas.stream().filter(l -> l.getId().equals(lineaId)).findFirst()
                .orElseThrow(() -> new ReglaNegocioException("La línea " + lineaId + " no es de este pedido"));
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

    public void marcarEnviado(String referencia) {
        if (estado != EstadoPedido.APROBADO) {
            throw new ReglaNegocioException("Solo se envían pedidos aprobados");
        }
        estado = EstadoPedido.ENVIADO;
        referenciaDistribuidora = referencia;
        enviadoEn = LocalDateTime.now();
    }

    public void marcarRecibido() {
        if (estado != EstadoPedido.ENVIADO) {
            throw new ReglaNegocioException("Solo se reciben pedidos enviados");
        }
        estado = EstadoPedido.RECIBIDO;
        recibidoEn = LocalDateTime.now();
    }

    public void rechazar() {
        exigirBorrador("rechazarlo");
        estado = EstadoPedido.RECHAZADO;
        rechazadoEn = LocalDateTime.now();
    }

    /** ¿Llega el pedido al importe mínimo que exige la distribuidora? */
    public boolean llegaAlPedidoMinimo() {
        return total.compareTo(distribuidora.getPedidoMinimo()) >= 0;
    }

    private void recalcularTotal() {
        total = lineas.stream().map(LineaPedido::getSubtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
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
    public List<LineaPedido> getLineas() { return Collections.unmodifiableList(lineas); }
}
