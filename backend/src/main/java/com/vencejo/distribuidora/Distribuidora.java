package com.vencejo.distribuidora;

import java.math.BigDecimal;
import java.time.LocalDateTime;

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

    /**
     * Huella SHA-256 del enlace secreto del portal. El enlace en sí no se guarda nunca.
     * null = la distribuidora no usa el portal (responde la simulada).
     */
    @Column(name = "portal_token_hash")
    private String portalTokenHash;

    @Column(name = "portal_enlace_creado_en")
    private LocalDateTime portalEnlaceCreadoEn;

    protected Distribuidora() {
        // requerido por JPA
    }

    /** Da acceso al portal con un enlace nuevo; el anterior deja de funcionar en ese momento. */
    public void activarPortal(String huellaDelEnlace) {
        this.portalTokenHash = huellaDelEnlace;
        this.portalEnlaceCreadoEn = LocalDateTime.now();
    }

    public void desactivarPortal() {
        this.portalTokenHash = null;
        this.portalEnlaceCreadoEn = null;
    }

    public boolean usaPortal() {
        return portalTokenHash != null;
    }

    public Long getId() { return id; }
    public String getNombre() { return nombre; }
    public String getEmail() { return email; }
    public String getTelefono() { return telefono; }
    public BigDecimal getPedidoMinimo() { return pedidoMinimo; }
    public int getDiasEntrega() { return diasEntrega; }
    public boolean isActiva() { return activa; }
    public LocalDateTime getPortalEnlaceCreadoEn() { return portalEnlaceCreadoEn; }
}
