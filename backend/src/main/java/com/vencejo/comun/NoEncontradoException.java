package com.vencejo.comun;

/** Se lanza cuando se pide algo que no existe (se traduce a HTTP 404). */
public class NoEncontradoException extends RuntimeException {
    public NoEncontradoException(String mensaje) {
        super(mensaje);
    }
}
