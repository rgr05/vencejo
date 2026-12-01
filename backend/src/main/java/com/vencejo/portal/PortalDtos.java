package com.vencejo.portal;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import com.vencejo.pedido.EstadoPedido;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Lo que ve y envía una distribuidora en su portal.
 *
 * A propósito NO incluye el stock de la tienda ni la explicación del agente: eso es información interna
 * de la tienda. La distribuidora solo ve lo que necesita para servir el pedido.
 */
public final class PortalDtos {

    private PortalDtos() {
    }

    public record LineaPortal(Long id, String sku, String nombre, String unidad, int cantidad,
                              Integer cantidadSolicitada, int unidadesPorLote,
                              BigDecimal precioUnitario, BigDecimal subtotal) {}

    public record PedidoPortal(Long id, EstadoPedido estado, String referencia, String nota, BigDecimal total,
                               LocalDateTime aprobadoEn, LocalDateTime confirmadoEn, LocalDateTime enviadoEn,
                               LocalDateTime recibidoEn, LocalDateTime rechazadoEn, List<LineaPortal> lineas) {}

    public record PortalResponse(String distribuidora, String tienda, int diasEntrega, List<PedidoPortal> pedidos) {}

    /** Cantidad que se sirve de una línea: de 0 (no queda) a lo que pidió la tienda. */
    public record CambioServido(@NotNull Long lineaId,
                                @Min(0) @Max(com.vencejo.producto.ProductoDtos.MAX_STOCK) int cantidad) {}

    /** Todo es opcional: lo normal es pulsar «Confirmar» y ya está. */
    public record ConfirmarRequest(
            @Size(max = 200) List<@Valid CambioServido> cambios,
            @Size(max = 40) @Pattern(regexp = "[\\p{L}\\p{N} ._/#-]*",
                    message = "solo letras, números, espacios y . _ / # -") String referencia,
            @Size(max = 500) String nota) {}

    public record RechazarRequest(@NotBlank(message = "cuéntale a la tienda por qué") @Size(max = 500) String motivo) {}

    /** El enlace secreto se devuelve UNA sola vez, al crearlo. Después solo existe su huella. */
    public record EnlaceNuevo(String secreto, LocalDateTime creadoEn) {}
}
