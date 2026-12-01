package com.vencejo.comun;

/** Se lanza cuando una operación rompe una regla del negocio, p. ej. vender más de lo que hay (HTTP 409). */
public class ReglaNegocioException extends RuntimeException {
    public ReglaNegocioException(String mensaje) {
        super(mensaje);
    }
}
