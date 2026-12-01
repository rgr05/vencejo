package com.vencejo.producto;

import org.hibernate.annotations.DynamicUpdate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;

/**
 * Un producto de la tienda.
 *
 * Ojo: stockActual NO se cambia desde la edición del producto. Solo cambia a través de
 * un movimiento (StockService), así el historial siempre explica el número que se ve.
 */
/*
 * @DynamicUpdate: al guardar, el UPDATE lleva solo las columnas que han cambiado. Sin esto, editar el
 * nombre o los mínimos reescribía también stock_actual con el valor leído al abrir la ficha, y si entre
 * medias se registraba una venta o una entrada, se perdía sin avisar.
 */
@Entity
@DynamicUpdate
public class Producto {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String sku;

    /** EAN/UPC u otro código que lleva la etiqueta del producto. Opcional y único. Ver CodigoBarras. */
    @Column(name = "codigo_barras")
    private String codigoBarras;
    private String nombre;
    private String categoria;
    private String unidad;

    @Column(name = "stock_actual")
    private int stockActual;

    /** Umbral de aviso: en cuanto el stock llega a este número, el producto aparece como "bajo". */
    @Column(name = "stock_minimo")
    private int stockMinimo;

    /** Hasta dónde queremos rellenar cuando reponemos. */
    @Column(name = "stock_objetivo")
    private int stockObjetivo;

    @Column(name = "distribuidora_preferida_id")
    private Long distribuidoraPreferidaId;

    protected Producto() {
        // requerido por JPA
    }

    public Producto(String sku, String nombre, String categoria, String unidad,
                    int stockMinimo, int stockObjetivo, Long distribuidoraPreferidaId) {
        this.sku = sku;
        this.stockActual = 0;
        actualizarDatos(nombre, categoria, unidad, stockMinimo, stockObjetivo, distribuidoraPreferidaId);
    }

    public void actualizarDatos(String nombre, String categoria, String unidad,
                                int stockMinimo, int stockObjetivo, Long distribuidoraPreferidaId) {
        if (stockObjetivo < stockMinimo) {
            throw new IllegalArgumentException("El stock objetivo no puede ser menor que el mínimo");
        }
        this.nombre = nombre;
        this.categoria = categoria;
        this.unidad = unidad;
        this.stockMinimo = stockMinimo;
        this.stockObjetivo = stockObjetivo;
        this.distribuidoraPreferidaId = distribuidoraPreferidaId;
    }

    /** Recibe el código ya normalizado (CodigoBarras.normalizarOpcional), o null para quitarlo. */
    public void asignarCodigoBarras(String codigoNormalizado) {
        this.codigoBarras = codigoNormalizado;
    }

    /** Solo debe llamarlo StockService, siempre junto a un Movimiento. */
    public void cambiarStock(int nuevoStock) {
        this.stockActual = nuevoStock;
    }

    public EstadoStock getEstado() {
        if (stockActual == 0) {
            return EstadoStock.AGOTADO;
        }
        if (stockActual <= stockMinimo) {
            return EstadoStock.BAJO;
        }
        return EstadoStock.OK;
    }

    public Long getId() { return id; }
    public String getSku() { return sku; }
    public String getCodigoBarras() { return codigoBarras; }
    public String getNombre() { return nombre; }
    public String getCategoria() { return categoria; }
    public String getUnidad() { return unidad; }
    public int getStockActual() { return stockActual; }
    public int getStockMinimo() { return stockMinimo; }
    public int getStockObjetivo() { return stockObjetivo; }
    public Long getDistribuidoraPreferidaId() { return distribuidoraPreferidaId; }
}
