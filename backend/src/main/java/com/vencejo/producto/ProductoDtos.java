package com.vencejo.producto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Objetos que entran y salen por la API (separados de la entidad a propósito). */
public final class ProductoDtos {

    private ProductoDtos() {}

    /** Tope razonable para cualquier cantidad de stock: evita números absurdos y desbordamientos de int. */
    public static final int MAX_STOCK = 1_000_000;

    public record ProductoResponse(Long id, String sku, String codigoBarras, String nombre, String categoria, String unidad,
                                   int stockActual, int stockMinimo, int stockObjetivo,
                                   Long distribuidoraPreferidaId, EstadoStock estado) {

        public static ProductoResponse de(Producto p) {
            return new ProductoResponse(p.getId(), p.getSku(), p.getCodigoBarras(), p.getNombre(), p.getCategoria(), p.getUnidad(),
                    p.getStockActual(), p.getStockMinimo(), p.getStockObjetivo(),
                    p.getDistribuidoraPreferidaId(), p.getEstado());
        }
    }

    /** Alta de producto. stockInicial se registra como un movimiento de ENTRADA. */
    public record CrearProductoRequest(
            @NotBlank @Size(max = 40) String sku,
            @NotBlank @Size(max = 160) String nombre,
            @Size(max = 80) String categoria,
            @NotBlank @Size(max = 20) String unidad,
            @Min(0) @Max(MAX_STOCK) int stockInicial,
            @Min(0) @Max(MAX_STOCK) int stockMinimo,
            @Min(0) @Max(MAX_STOCK) int stockObjetivo,
            Long distribuidoraPreferidaId,
            @Size(max = CodigoBarras.MAX_LONGITUD) String codigoBarras) {}

    /**
     * Edición: no incluye el stock, que solo cambia con movimientos, ni el código de barras, que tiene
     * su propia ruta (así un cliente antiguo que no lo envía no lo borra sin querer).
     */
    public record EditarProductoRequest(
            @NotBlank @Size(max = 160) String nombre,
            @Size(max = 80) String categoria,
            @NotBlank @Size(max = 20) String unidad,
            @Min(0) @Max(MAX_STOCK) int stockMinimo,
            @Min(0) @Max(MAX_STOCK) int stockObjetivo,
            Long distribuidoraPreferidaId) {}

    /** Asignar o quitar (null o vacío) el código de barras de un producto. */
    public record CodigoBarrasRequest(@Size(max = CodigoBarras.MAX_LONGITUD) String codigoBarras) {}
}
