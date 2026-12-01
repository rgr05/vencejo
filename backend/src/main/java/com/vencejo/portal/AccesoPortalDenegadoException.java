package com.vencejo.portal;

/** El enlace del portal no existe, ya no vale o está mal copiado. Siempre el mismo mensaje: no damos pistas. */
public class AccesoPortalDenegadoException extends RuntimeException {

    public AccesoPortalDenegadoException() {
        super("Este enlace no funciona. Puede que esté incompleto o que la tienda haya creado uno nuevo: pídeles el enlace actualizado.");
    }
}
