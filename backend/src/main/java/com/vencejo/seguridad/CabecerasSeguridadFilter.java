package com.vencejo.seguridad;

import java.io.IOException;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Cabeceras HTTP que le dicen al navegador que sea más estricto con nuestra web.
 * No cambian nada visible, pero cierran la puerta a ataques típicos:
 *
 * - Content-Security-Policy: solo se ejecuta JavaScript de nuestro propio dominio. Si alguien consiguiera
 *   colar un &lt;script&gt; en un nombre de producto, el navegador no lo ejecutaría (XSS).
 *   Se permiten las fuentes de Google Fonts, que usa la identidad visual.
 * - X-Frame-Options / frame-ancestors: nadie puede meter Vencejo dentro de un iframe en otra web
 *   para engañar al usuario y que pulse "Aprobar" sin saberlo (clickjacking).
 * - X-Content-Type-Options: el navegador no "adivina" el tipo de un archivo.
 * - Referrer-Policy: no se envía la URL completa a otras webs al seguir un enlace.
 * - Strict-Transport-Security: una vez visitada por HTTPS, el navegador ya no usa HTTP (Render da HTTPS).
 * - Permissions-Policy: solo nuestra propia página puede pedir la cámara (para escanear códigos de barras);
 *   ninguna web ajena incrustada puede pedirla. Micrófono, ubicación y pagos quedan bloqueados.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class CabecerasSeguridadFilter extends OncePerRequestFilter {

    static final String CSP = String.join("; ",
            "default-src 'self'",
            // 'wasm-unsafe-eval' deja ejecutar WebAssembly (el lector de albaranes, que va en el navegador).
            // No permite eval() de JavaScript: el código sigue teniendo que venir de nuestro dominio.
            "script-src 'self' 'wasm-unsafe-eval'",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "font-src 'self' https://fonts.gstatic.com",
            "img-src 'self' data: blob:", // blob: = vista previa de la foto del albarán, que no sale del navegador
            "connect-src 'self'",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'");

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        response.setHeader("Content-Security-Policy", CSP);
        response.setHeader("X-Frame-Options", "DENY");
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
        response.setHeader("Strict-Transport-Security", "max-age=31536000");
        response.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=(), payment=()");
        chain.doFilter(request, response);
    }
}
