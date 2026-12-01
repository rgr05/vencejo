package com.vencejo.movimiento;

import java.time.LocalDateTime;

import com.vencejo.producto.Producto;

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

/** Una línea del historial de stock. Nunca se edita ni se borra: si hay un error, se hace un AJUSTE. */
@Entity
public class Movimiento {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "producto_id")
    private Producto producto;

    @Enumerated(EnumType.STRING)
    private TipoMovimiento tipo;

    private int cantidad;
    private String motivo;

    @Column(name = "pedido_id")
    private Long pedidoId;

    @Column(name = "creado_en")
    private LocalDateTime creadoEn;

    protected Movimiento() {
        // requerido por JPA
    }

    public Movimiento(Producto producto, TipoMovimiento tipo, int cantidad, String motivo) {
        this(producto, tipo, cantidad, motivo, null);
    }

    /** pedidoId enlaza el movimiento con el pedido que lo causó (p. ej. la ENTRADA al recibir un pedido). */
    public Movimiento(Producto producto, TipoMovimiento tipo, int cantidad, String motivo, Long pedidoId) {
        this.producto = producto;
        this.pedidoId = pedidoId;
        this.tipo = tipo;
        this.cantidad = cantidad;
        this.motivo = motivo;
        this.creadoEn = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public Producto getProducto() { return producto; }
    public TipoMovimiento getTipo() { return tipo; }
    public int getCantidad() { return cantidad; }
    public String getMotivo() { return motivo; }
    public Long getPedidoId() { return pedidoId; }
    public LocalDateTime getCreadoEn() { return creadoEn; }
}
