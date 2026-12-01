package com.vencejo.agente;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.stream.Collectors;

import com.vencejo.comun.Unidades;
import com.vencejo.distribuidora.OfertaCatalogo;

/** Textos que escribe el agente cuando NO hay IA (modo "solo reglas"). También sirven de datos para el LLM. */
final class Redaccion {

    private Redaccion() {
    }

    static String explicarPorReglas(List<LineaPropuesta> lineas) {
        OfertaCatalogo o = lineas.get(0).oferta();
        String cabecera = "Propongo pedir " + lineas.size() + (lineas.size() == 1 ? " producto" : " productos")
                + " a " + o.distribuidoraNombre() + ", que entrega en " + dias(o.diasEntrega()) + ".";
        return cabecera + "\n" + detalle(lineas);
    }

    /** Solo las líneas, sin cabecera (para añadir productos a un borrador que ya existe). */
    static String detalle(List<LineaPropuesta> lineas) {
        return lineas.stream().map(Redaccion::linea).collect(Collectors.joining("\n"));
    }

    /** Ej.: «Tornillo 4x40: quedan 3 cajas y el mínimo es 5. Pido 12 cajas (2 lotes de 6) para llegar a 15.» */
    static String linea(LineaPropuesta l) {
        var a = l.aviso();
        String quedan = switch (a.stockActual()) {
            case 0 -> "está agotado";
            case 1 -> "queda " + unidades(1, a.unidad());
            default -> "quedan " + unidades(a.stockActual(), a.unidad());
        };
        int lote = l.oferta().unidadesPorLote();
        String lotes = lote <= 1 ? "" : " (" + l.lotes() + (l.lotes() == 1 ? " lote" : " lotes") + " de " + lote + ")";
        String minimo = l.notaTemporada() == null
                ? " y el mínimo es " + a.stockMinimo()
                : "; para esta temporada conviene tener al menos " + a.stockMinimo();
        String texto = "- " + a.nombre() + ": " + quedan + minimo
                + ". Pido " + unidades(l.cantidad(), a.unidad()) + lotes + " para llegar a " + a.stockObjetivo() + ".";
        if (l.notaTemporada() != null) {
            texto += " " + l.notaTemporada();
        }
        if (l.eleccionNoObvia()) {
            texto += " Elijo " + l.oferta().distribuidoraNombre() + ": " + l.motivoEleccion() + ".";
        }
        return texto;
    }

    static String unidades(int cantidad, String unidad) {
        return Unidades.texto(cantidad, unidad);
    }

    static String plural(String unidad) {
        return Unidades.plural(unidad);
    }

    /** 46.8 → "46,80 €" (formato español). */
    static String euros(BigDecimal importe) {
        return importe.setScale(2, RoundingMode.HALF_UP).toPlainString().replace('.', ',') + " €";
    }

    private static String dias(int dias) {
        return dias == 1 ? "1 día" : dias + " días";
    }
}
