package com.vencejo.agente;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;

import com.vencejo.distribuidora.OfertaCatalogo;
import com.vencejo.panel.AvisoStock;

/**
 * La parte del agente que NO usa IA: reglas fijas, fáciles de probar y que nunca se equivocan con los números.
 *
 * - Cuánto pedir: lo que falta hasta stock_objetivo, redondeado hacia arriba al lote de la distribuidora.
 * - A quién: la distribuidora preferida si la vende; si no, la más barata para esa cantidad.
 *
 * No tiene dependencias de Spring ni de la base de datos: son funciones puras (misma entrada, misma salida).
 */
public final class PlanificadorReposicion {

    private PlanificadorReposicion() {
    }

    /** Resultado de elegir distribuidora. hayQueDecidir = había varias opciones y ninguna preferida. */
    public record Eleccion(OfertaCatalogo oferta, String motivo, boolean hayQueDecidir, String decididaPor) {}

    /** Ejemplo: faltan 8 y se vende en cajas de 12 → pide 12. Faltan 13 → pide 24. */
    public static int cantidadAPedir(int stockActual, int stockObjetivo, int unidadesPorLote) {
        int lote = Math.max(1, unidadesPorLote);
        int faltan = Math.max(1, stockObjetivo - stockActual); // si está justo en el mínimo, al menos 1
        int lotes = (faltan + lote - 1) / lote;                // división redondeando hacia arriba
        return lotes * lote;
    }

    public static Eleccion elegirPorReglas(AvisoStock aviso, List<OfertaCatalogo> candidatos) {
        if (candidatos.isEmpty()) {
            throw new IllegalArgumentException("Ninguna distribuidora vende " + aviso.nombre());
        }
        Long preferida = aviso.distribuidoraPreferidaId();
        if (preferida != null) {
            for (OfertaCatalogo o : candidatos) {
                if (o.distribuidoraId().equals(preferida)) {
                    return new Eleccion(o, "es tu distribuidora preferida para este producto", false, "Reglas");
                }
            }
        }
        if (candidatos.size() == 1) {
            return new Eleccion(candidatos.get(0), "es la única que lo vende", false, "Reglas");
        }
        OfertaCatalogo masBarata = candidatos.stream()
                .min(Comparator.comparing((OfertaCatalogo o) -> coste(aviso, o)).thenComparingInt(OfertaCatalogo::diasEntrega))
                .orElseThrow();
        return new Eleccion(masBarata, "es la opción más barata para la cantidad que hace falta ("
                + Redaccion.euros(coste(aviso, masBarata)) + ")", true, "Reglas");
    }

    /** Lo que costaría reponer el producto con esa oferta (teniendo en cuenta su lote). */
    public static BigDecimal coste(AvisoStock aviso, OfertaCatalogo oferta) {
        int cantidad = cantidadAPedir(aviso.stockActual(), aviso.stockObjetivo(), oferta.unidadesPorLote());
        return oferta.precioUnitario().multiply(BigDecimal.valueOf(cantidad));
    }
}
