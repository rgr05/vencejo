package com.vencejo.pedido;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

/** Lo que entra y sale por la API de pedidos. Son "records": clases de solo datos. */
public final class PedidoDtos {

    private PedidoDtos() {
    }

    /** cantidadSolicitada: lo que pidió la tienda, solo si la distribuidora sirve otra cantidad. */
    public record LineaResponse(Long id, Long productoId, String sku, String nombre, String unidad,
                                int cantidad, Integer cantidadSolicitada, int unidadesPorLote, BigDecimal precioUnitario, BigDecimal subtotal,
                                int stockActual, int stockMinimo, int stockObjetivo) {}

    public record PedidoResponse(Long id, Long distribuidoraId, String distribuidoraNombre, int diasEntrega,
                                 BigDecimal pedidoMinimo, boolean llegaAlPedidoMinimo,
                                 EstadoPedido estado, OrigenPedido origen,
                                 String explicacionAgente, String redactadoPor, String referenciaDistribuidora,
                                 BigDecimal total, LocalDateTime creadoEn, LocalDateTime aprobadoEn,
                                 LocalDateTime enviadoEn, LocalDateTime recibidoEn, LocalDateTime rechazadoEn,
                                 LocalDateTime entregaPrevista, boolean viaPortal, LocalDateTime confirmadoEn,
                                 QuienRechaza rechazadoPor, String notaDistribuidora,
                                 List<LineaResponse> lineas) {}

    /** Cambio de cantidad de una línea. Con cantidad 0 la línea se quita del pedido. */
    public record CambioLinea(@NotNull Long lineaId, @Min(0) @Max(com.vencejo.producto.ProductoDtos.MAX_STOCK) int cantidad) {}

    public record EditarLineasRequest(@NotEmpty List<@Valid CambioLinea> cambios) {}
}
