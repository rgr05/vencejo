package com.vencejo.seguridad;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;

import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;

/**
 * Envuelve una petición que NO dice cuánto mide su cuerpo (p. ej. "Transfer-Encoding: chunked", donde
 * Content-Length no existe) para que no se pueda leer más de {@code maxBytes}.
 *
 * Sin esto, el tope de tamaño de {@link ProteccionDemoFilter} se saltaba: solo miraba Content-Length, y un
 * cuerpo "chunked" de cientos de MB se leía entero en memoria hasta tumbar el servidor.
 *
 * Los bytes se cuentan según se leen. En cuanto se pasa del tope se lanza
 * {@link CuerpoDemasiadoGrandeException} y se deja de leer: nunca se acumula más de lo permitido.
 * Esa excepción acaba en un 413 (ver ApiExceptionHandler y ProteccionDemoFilter).
 */
public class CuerpoLimitadoRequest extends HttpServletRequestWrapper {

    private final long maxBytes;
    private ServletInputStream entrada;
    private BufferedReader lector;

    CuerpoLimitadoRequest(HttpServletRequest peticion, long maxBytes) {
        super(peticion);
        this.maxBytes = maxBytes;
    }

    @Override
    public ServletInputStream getInputStream() throws IOException {
        if (lector != null) {
            throw new IllegalStateException("getReader() ya se ha usado en esta petición");
        }
        if (entrada == null) {
            entrada = new EntradaConTope(super.getInputStream(), maxBytes);
        }
        return entrada;
    }

    /** El lector de texto pasa por el mismo contador que getInputStream(). */
    @Override
    public BufferedReader getReader() throws IOException {
        if (lector == null) {
            if (entrada != null) {
                throw new IllegalStateException("getInputStream() ya se ha usado en esta petición");
            }
            String nombre = getCharacterEncoding();
            Charset juego = nombre == null ? StandardCharsets.UTF_8 : Charset.forName(nombre);
            lector = new BufferedReader(new InputStreamReader(new EntradaConTope(super.getInputStream(), maxBytes), juego));
        }
        return lector;
    }

    /** Se lanza al pasar del tope. Es una IOException porque ocurre leyendo el cuerpo. */
    public static class CuerpoDemasiadoGrandeException extends IOException {
        public CuerpoDemasiadoGrandeException(long maxBytes) {
            super("El cuerpo de la petición supera el máximo de " + maxBytes + " bytes");
        }
    }

    /** Flujo que delega en el original y cuenta lo leído. */
    private static final class EntradaConTope extends ServletInputStream {
        private final ServletInputStream original;
        private final long maxBytes;
        private long leidos;

        EntradaConTope(ServletInputStream original, long maxBytes) {
            this.original = original;
            this.maxBytes = maxBytes;
        }

        @Override
        public int read() throws IOException {
            int b = original.read();
            if (b != -1) {
                contar(1);
            }
            return b;
        }

        @Override
        public int read(byte[] destino, int desde, int cuantos) throws IOException {
            int n = original.read(destino, desde, cuantos);
            if (n > 0) {
                contar(n);
            }
            return n;
        }

        private void contar(int n) throws CuerpoDemasiadoGrandeException {
            leidos += n;
            if (leidos > maxBytes) {
                throw new CuerpoDemasiadoGrandeException(maxBytes);
            }
        }

        @Override
        public boolean isFinished() {
            return original.isFinished();
        }

        @Override
        public boolean isReady() {
            return original.isReady();
        }

        @Override
        public void setReadListener(ReadListener listener) {
            original.setReadListener(listener);
        }

        @Override
        public void close() throws IOException {
            original.close();
        }
    }
}
