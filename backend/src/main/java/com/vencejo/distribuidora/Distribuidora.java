package com.vencejo.distribuidora;

import java.math.BigDecimal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;

@Entity
public class Distribuidora {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String nombre;
    private String email;
    private String telefono;

    @Column(name = "pedido_minimo")
    private BigDecimal pedidoMinimo;

    @Column(name = "dias_entrega")
    private int diasEntrega;

    private boolean activa;

    protected Distribuidora() {
        // requerido por JPA
    }

    public Long getId() { return id; }
    public String getNombre() { return nombre; }
    public String getEmail() { return email; }
    public String getTelefono() { return telefono; }
    public BigDecimal getPedidoMinimo() { return pedidoMinimo; }
    public int getDiasEntrega() { return diasEntrega; }
    public boolean isActiva() { return activa; }
}
