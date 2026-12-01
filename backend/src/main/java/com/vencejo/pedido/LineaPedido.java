package com.vencejo.pedido;

import java.math.BigDecimal;

import com.vencejo.producto.Producto;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** Una línea de un pedido: qué producto, cuántas unidades y a qué precio. */
@Entity
@Table(name = "linea_pedido")
public class LineaPedido {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "pedido_id")
    private Pedido pedido;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "producto_id")
    private Producto producto;

    private int cantidad;

    /** Lo que pidió la tienda, si la distribuidora decidió servir otra cantidad. null = se sirve todo. */
    @Column(name = "cantidad_solicitada")
    private Integer cantidadSolicitada;

    /** Se copia el precio del catálogo al crear la línea: si mañana sube, este pedido no cambia. */
    @Column(name = "precio_unitario")
    private BigDecimal precioUnitario;

    protected LineaPedido() {
        // requerido por JPA
    }

    LineaPedido(Pedido pedido, Producto producto, int cantidad, BigDecimal precioUnitario) {
        if (cantidad <= 0) {
            throw new IllegalArgumentException("La cantidad de una línea debe ser mayor que 0");
        }
        this.pedido = pedido;
        this.producto = producto;
        this.cantidad = cantidad;
        this.precioUnitario = precioUnitario;
    }

    void cambiarCantidad(int nuevaCantidad) {
        if (nuevaCantidad <= 0) {
            throw new IllegalArgumentException("La cantidad de una línea debe ser mayor que 0");
        }
        this.cantidad = nuevaCantidad;
    }

    /** La distribuidora sirve "cantidad" de lo pedido: entre 0 (no le queda) y lo que pidió la tienda. */
    void ajustarServida(int servida) {
        int pedida = cantidadSolicitada != null ? cantidadSolicitada : cantidad;
        if (servida < 0 || servida > pedida) {
            throw new IllegalArgumentException("De " + producto.getNombre() + " se pidieron " + pedida
                    + ": puedes servir entre 0 y " + pedida);
        }
        this.cantidadSolicitada = servida == pedida ? null : pedida;
        this.cantidad = servida;
    }

    public BigDecimal getSubtotal() {
        return precioUnitario.multiply(BigDecimal.valueOf(cantidad));
    }

    public Long getId() { return id; }
    public Pedido getPedido() { return pedido; }
    public Producto getProducto() { return producto; }
    public int getCantidad() { return cantidad; }
    public BigDecimal getPrecioUnitario() { return precioUnitario; }
    public Integer getCantidadSolicitada() { return cantidadSolicitada; }
}
