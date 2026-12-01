package com.vencejo.movimiento;

public enum TipoMovimiento {
    /** Llega mercancía: suma la cantidad. */
    ENTRADA,
    /** Se vende o se consume: resta la cantidad. */
    SALIDA,
    /** Corrección (rotura, recuento): la cantidad puede ser positiva o negativa. */
    AJUSTE
}
