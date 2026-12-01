package com.vencejo.agente;

import java.math.BigDecimal;

import com.vencejo.agente.PlanificadorReposicion.Eleccion;
import com.vencejo.distribuidora.OfertaCatalogo;
import com.vencejo.panel.AvisoStock;

/**
 * Lo que el agente propone pedir de un producto, con los datos que necesita para explicarlo.
 *
 * @param notaTemporada si la previsión de temporada ha subido el mínimo o el objetivo, la frase que lo explica;
 *                      null si se han usado los números que configuró el usuario
 */
public record LineaPropuesta(AvisoStock aviso, OfertaCatalogo oferta, int cantidad, String motivoEleccion,
                             String decididaPor, String notaTemporada) {

    public LineaPropuesta(AvisoStock aviso, OfertaCatalogo oferta, int cantidad, String motivoEleccion, String decididaPor) {
        this(aviso, oferta, cantidad, motivoEleccion, decididaPor, null);
    }

    public static LineaPropuesta de(AvisoStock aviso, Eleccion eleccion) {
        return de(aviso, eleccion, null);
    }

    public static LineaPropuesta de(AvisoStock aviso, Eleccion eleccion, String notaTemporada) {
        OfertaCatalogo o = eleccion.oferta();
        int cantidad = PlanificadorReposicion.cantidadAPedir(aviso.stockActual(), aviso.stockObjetivo(), o.unidadesPorLote());
        return new LineaPropuesta(aviso, o, cantidad, eleccion.motivo(), eleccion.decididaPor(), notaTemporada);
    }

    public int lotes() {
        return cantidad / Math.max(1, oferta.unidadesPorLote());
    }

    public BigDecimal subtotal() {
        return oferta.precioUnitario().multiply(BigDecimal.valueOf(cantidad));
    }

    /** La distribuidora no salía sola de las reglas (no había preferida): merece explicarlo. */
    public boolean eleccionNoObvia() {
        return aviso.distribuidoraPreferidaId() == null || !aviso.distribuidoraPreferidaId().equals(oferta.distribuidoraId());
    }
}
