package com.vencejo.pedido;

/**
 * Ciclo de vida de un pedido:
 *
 *   BORRADOR ──aprobar──> APROBADO ──(distribuidora simulada)──────────────> ENVIADO ──(llega)──> RECIBIDO
 *      │                     │
 *      │                     └──(portal: la distribuidora confirma)──> CONFIRMADO ──(lo envía)──> ENVIADO
 *      │                     └──(portal: la distribuidora no puede servirlo)──> RECHAZADO
 *      └──rechazar (tienda)──> RECHAZADO
 */
public enum EstadoPedido {
    BORRADOR, APROBADO, CONFIRMADO, ENVIADO, RECIBIDO, RECHAZADO;

    /** Un pedido "abierto" todavía va a traer mercancía (o puede traerla si se aprueba). */
    public boolean estaAbierto() {
        return this == BORRADOR || this == APROBADO || this == CONFIRMADO || this == ENVIADO;
    }
}
