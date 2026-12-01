package com.vencejo.pedido;

/**
 * Ciclo de vida de un pedido:
 *
 *   BORRADOR ──aprobar──> APROBADO ──(se envía a la distribuidora)──> ENVIADO ──(llega)──> RECIBIDO
 *      │
 *      └──rechazar──> RECHAZADO
 */
public enum EstadoPedido {
    BORRADOR, APROBADO, ENVIADO, RECIBIDO, RECHAZADO;

    /** Un pedido "abierto" todavía va a traer mercancía (o puede traerla si se aprueba). */
    public boolean estaAbierto() {
        return this == BORRADOR || this == APROBADO || this == ENVIADO;
    }
}
