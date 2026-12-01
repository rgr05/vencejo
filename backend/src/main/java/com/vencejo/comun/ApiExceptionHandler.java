package com.vencejo.comun;

import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import com.vencejo.portal.AccesoPortalDenegadoException;
import com.vencejo.seguridad.ProteccionDemoFilter;

/**
 * Convierte las excepciones en respuestas JSON con un mensaje legible,
 * para que el frontend pueda mostrárselo al usuario tal cual.
 */
@RestControllerAdvice
public class ApiExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    public record ErrorApi(String mensaje) {}

    @ExceptionHandler(NoEncontradoException.class)
    public ResponseEntity<ErrorApi> noEncontrado(NoEncontradoException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ErrorApi(e.getMessage()));
    }

    @ExceptionHandler(ReglaNegocioException.class)
    public ResponseEntity<ErrorApi> reglaNegocio(ReglaNegocioException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(new ErrorApi(e.getMessage()));
    }

    /**
     * Enlace del portal inválido. 401 SIN la cabecera WWW-Authenticate: así el navegador no abre la
     * ventanita de usuario y contraseña, y la página puede explicar qué hacer.
     */
    @ExceptionHandler(AccesoPortalDenegadoException.class)
    public ResponseEntity<ErrorApi> accesoPortal(AccesoPortalDenegadoException e) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(new ErrorApi(e.getMessage()));
    }

    /** Dos personas cambiaron el mismo pedido a la vez (p. ej. tienda y distribuidora): gana el primero. */
    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    public ResponseEntity<ErrorApi> cambioSimultaneo(ObjectOptimisticLockingFailureException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ErrorApi("Alguien ha cambiado este pedido a la vez que tú. Recarga la página y vuelve a intentarlo."));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorApi> validacion(MethodArgumentNotValidException e) {
        String mensaje = e.getBindingResult().getFieldErrors().stream()
                .map(err -> err.getField() + ": " + err.getDefaultMessage())
                .collect(Collectors.joining("; "));
        return ResponseEntity.badRequest().body(new ErrorApi(mensaje));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ErrorApi> integridad(DataIntegrityViolationException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ErrorApi("Los datos no cumplen las reglas de la base de datos (¿SKU repetido o umbrales incoherentes?)"));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ErrorApi> argumento(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(new ErrorApi(e.getMessage()));
    }

    /**
     * JSON mal formado o con un valor imposible (p. ej. un tipo de movimiento que no existe).
     * Spring también envuelve aquí los fallos de lectura del cuerpo, como el de un cuerpo demasiado grande.
     */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorApi> jsonIlegible(HttpMessageNotReadableException e) {
        if (ProteccionDemoFilter.causadoPorCuerpoGrande(e)) {
            // Cuerpo sin Content-Length cortado al pasar de 64 KB (ver CuerpoLimitadoRequest)
            return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                    .body(new ErrorApi(ProteccionDemoFilter.MENSAJE_DEMASIADO_GRANDE));
        }
        return ResponseEntity.badRequest().body(new ErrorApi("Los datos enviados no tienen el formato esperado"));
    }

    /** Un parámetro de la URL con un tipo incorrecto, p. ej. /api/pedidos/abc. */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ErrorApi> parametroIncorrecto(MethodArgumentTypeMismatchException e) {
        return ResponseEntity.badRequest().body(new ErrorApi("El parámetro «" + e.getName() + "» no es válido"));
    }

    /** Una URL que no existe: 404 normal, sin ensuciar el log. */
    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ErrorApi> rutaInexistente(NoResourceFoundException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ErrorApi("No existe esa dirección"));
    }

    /**
     * Cualquier otro fallo: se apunta en el log con todo detalle, pero al usuario solo le llega un mensaje
     * genérico. Así no se filtran nombres de tablas, consultas SQL ni rutas internas del servidor.
     */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorApi> inesperado(Exception e) throws Exception {
        if (e instanceof org.springframework.web.ErrorResponse) {
            throw e; // errores HTTP "normales" de Spring (405, 415...): que los gestione Spring como siempre
        }
        log.error("Error inesperado", e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(new ErrorApi("Algo ha fallado en el servidor. Inténtalo de nuevo en un momento."));
    }
}
