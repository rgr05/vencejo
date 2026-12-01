package com.vencejo.panel;

/** Una fila de la vista v_stock_bajo: un producto que necesita reposición. */
public record AvisoStock(Long id, String sku, String nombre, String categoria, String unidad,
                         int stockActual, int stockMinimo, int stockObjetivo,
                         int cantidadSugerida, Long distribuidoraPreferidaId) {}
