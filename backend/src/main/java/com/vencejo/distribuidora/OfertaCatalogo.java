package com.vencejo.distribuidora;

import java.math.BigDecimal;

/** Lo que ofrece UNA distribuidora para UN producto: precio, tamaño de lote y condiciones. */
public record OfertaCatalogo(Long productoId, Long distribuidoraId, String distribuidoraNombre,
                             BigDecimal precioUnitario, int unidadesPorLote,
                             int diasEntrega, BigDecimal pedidoMinimo) {}
