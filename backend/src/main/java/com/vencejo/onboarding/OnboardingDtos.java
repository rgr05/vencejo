package com.vencejo.onboarding;

import java.math.BigDecimal;
import java.util.List;

import com.vencejo.onboarding.LectorCsvProductos.Fila;
import com.vencejo.producto.ProductoDtos;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Lo que entra y sale por la API de onboarding. */
public final class OnboardingDtos {

    private OnboardingDtos() {}

    /** La tienda, más un resumen de lo que ya está configurado (para el asistente y el panel). */
    public record Tienda(Datos datos, Progreso progreso, boolean permitirReinicio) {

        public record Datos(String nombre, String tipoNegocio, String ciudad, String responsable, String email,
                            boolean esDemo, boolean onboardingCompletado) {}

        public record Progreso(int productos, int conMinimo, int distribuidoras, int conDistribuidora,
                               int enStockBajo, int pedidos) {}
    }

    public record DatosTienda(
            @NotBlank @Size(max = 120) String nombre,
            @Size(max = 60) String tipoNegocio,
            @Size(max = 80) String ciudad,
            @Size(max = 120) String responsable,
            @Email @Size(max = 160) String email) {}

    /** Primer paso del asistente: empezar con la tienda vacía o con la ferretería de ejemplo. */
    public record EmpezarRequest(boolean ejemplo, @Valid DatosTienda datos) {}

    public record ResultadoImportacion(List<Fila> filas, List<String> columnasReconocidas,
                                       List<String> columnasIgnoradas, int validas, int conErrores,
                                       int creados, List<String> distribuidorasNuevas) {}

    public record Umbral(@NotNull Long productoId,
                         @Min(0) @Max(ProductoDtos.MAX_STOCK) int stockMinimo,
                         @Min(0) @Max(ProductoDtos.MAX_STOCK) int stockObjetivo) {}

    public record UmbralesRequest(@NotNull @Size(max = 1000) List<@Valid Umbral> umbrales) {}

    public record NuevaDistribuidora(
            @NotBlank @Size(max = 120) String nombre,
            @Email @Size(max = 160) String email,
            @Size(max = 30) String telefono,
            @DecimalMin("0") @DecimalMax("99999999") BigDecimal pedidoMinimo,
            @Min(0) @Max(60) int diasEntrega) {}

    public record AsignacionCatalogo(@NotNull Long productoId, @NotNull Long distribuidoraId,
                                     @NotNull @DecimalMin("0") @DecimalMax("99999999") BigDecimal precioUnitario,
                                     @Min(1) @Max(10_000) int unidadesPorLote) {}

    public record CatalogoRequest(@NotNull @Size(max = 1000) List<@Valid AsignacionCatalogo> asignaciones) {}
}
