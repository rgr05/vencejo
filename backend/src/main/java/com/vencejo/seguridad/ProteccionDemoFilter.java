package com.vencejo.seguridad;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Set;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Protege la demo publicada, que cualquiera con el enlace puede usar.
 *
 * 1. CONTRASEÑA OPCIONAL. Si defines las variables de entorno DEMO_USUARIO y DEMO_CLAVE, el navegador
 *    pide usuario y contraseña al abrir la web (autenticación "Basic" de HTTP, sin pantallas nuevas).
 *    Si no las defines, se puede LEER (la app carga) pero NO CAMBIAR nada: cualquier petición que cambie
 *    datos responde 503. Así una instalación con datos reales que olvidó la contraseña no queda expuesta
 *    (por ejemplo, a que un desconocido vacíe todas las tablas con /api/onboarding/empezar).
 *    Para la demo pública, abierta a propósito, hay que decirlo explícitamente con DEMO_ABIERTA=true.
 *    Ojo: Basic solo es seguro sobre HTTPS (Render lo da), porque la contraseña viaja en cada petición.
 *
 * 2. LÍMITE DE PETICIONES. Las peticiones que CAMBIAN datos (POST, PUT...) se cuentan por IP y por minuto.
 *    Así un script no puede llenar la base de datos gratuita de Neon ni tumbar el servidor.
 *    Las más caras (agente y simulación) tienen un límite más bajo. Leer (GET) no tiene límite.
 *
 * 3. PORTAL DE DISTRIBUIDORAS. Las distribuidoras no conocen la contraseña de la demo: entran con su
 *    enlace secreto, que comprueba el propio portal. Por eso la página /portal, su API (/api/portal...)
 *    y los archivos que necesita para dibujarse (/assets/..., el icono) no piden la contraseña.
 *    El JavaScript y el CSS no son secretos (el código está en GitHub); los DATOS siguen protegidos.
 *    Las rutas libres se comprueban con una expresión estricta: nada de "..", ";" ni "%" que pueda
 *    disfrazar /api/portal/../pedidos. Y la API del portal tiene su propio límite, también en lecturas.
 *
 * 4. TAMAÑO DEL CUERPO. Más de 64 KB se rechaza con 413: de entrada si lo dice Content-Length, y al leerlo
 *    (CuerpoLimitadoRequest) si no lo dice, como en "Transfer-Encoding: chunked".
 *
 * /api/salud queda siempre libre: Render la usa para saber si la app está viva.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
public class ProteccionDemoFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(ProteccionDemoFilter.class);

    static final String RUTA_SALUD = "/api/salud";
    /** Ninguna petición de esta API necesita más de 64 KB: lo demás se rechaza sin leerlo. */
    static final long MAX_CUERPO_BYTES = 64 * 1024;
    public static final String MENSAJE_DEMASIADO_GRANDE = "La petición es demasiado grande.";
    /** Rutas que no piden la contraseña de la demo (ver punto 3). Solo letras, números, "_", "-" y ".". */
    static final Pattern RUTAS_SIN_CONTRASENA = Pattern.compile(
            "/portal|/api/portal(/[A-Za-z0-9_-]+)*|/assets/[A-Za-z0-9][A-Za-z0-9._-]*|/favicon\\.(svg|ico)");
    private static final Pattern API_PORTAL = Pattern.compile("/api/portal(/.*)?");
    /** Las más costosas. «Empezar» (asistente de bienvenida) vacía o recarga todas las tablas. */
    private static final Set<String> RUTAS_CARAS = Set.of("/api/agente/ejecutar", "/api/simulacion/dia-de-ventas",
            "/api/onboarding/empezar");

    private final byte[] credencialEsperada; // null = sin contraseña
    /** Sin contraseña: true = demo pública abierta a propósito; false = solo lectura. */
    private final boolean demoAbierta;
    private final LimitadorPeticiones escrituras;
    private final LimitadorPeticiones caras;
    private final LimitadorPeticiones portal;

    public ProteccionDemoFilter(@Value("${vencejo.demo.usuario:}") String usuario,
                                @Value("${vencejo.demo.clave:}") String clave,
                                @Value("${vencejo.demo.escrituras-por-minuto:60}") int escriturasPorMinuto,
                                @Value("${vencejo.demo.acciones-caras-por-minuto:6}") int carasPorMinuto,
                                @Value("${vencejo.demo.portal-por-minuto:120}") int portalPorMinuto,
                                @Value("${vencejo.demo.abierta:false}") boolean demoAbierta) {
        boolean conClave = !usuario.isBlank() && !clave.isBlank();
        this.credencialEsperada = conClave ? (usuario + ":" + clave).getBytes(StandardCharsets.UTF_8) : null;
        this.demoAbierta = demoAbierta;
        this.escrituras = new LimitadorPeticiones(escriturasPorMinuto, escriturasPorMinuto * 10);
        this.caras = new LimitadorPeticiones(carasPorMinuto, carasPorMinuto * 10);
        this.portal = new LimitadorPeticiones(portalPorMinuto, portalPorMinuto * 10);
        log.info("Protección de la demo: contraseña {}, {} cambios/min por IP, {} acciones caras/min por IP",
                conClave ? "ACTIVADA" : "desactivada (define DEMO_USUARIO y DEMO_CLAVE para activarla)",
                escriturasPorMinuto, carasPorMinuto);
        if (!conClave && !demoAbierta) {
            log.warn("Sin DEMO_USUARIO/DEMO_CLAVE y sin DEMO_ABIERTA=true: la API es de SOLO LECTURA "
                    + "(las peticiones que cambian datos responden 503)");
        }
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String ruta = request.getRequestURI();
        if (RUTA_SALUD.equals(ruta)) {
            chain.doFilter(request, response);
            return;
        }
        boolean esApiPortal = API_PORTAL.matcher(ruta).matches();
        if (esApiPortal) {
            // Lo que devuelve el portal no debe quedarse en la caché del navegador ni de ningún proxy
            response.setHeader("Cache-Control", "no-store");
            if (!portal.permitir(ipDelCliente(request))) {
                demasiadas(request, response, ruta);
                return;
            }
        }
        if (credencialEsperada != null && !RUTAS_SIN_CONTRASENA.matcher(ruta).matches()
                && !credencialCorrecta(request.getHeader("Authorization"))) {
            response.setHeader("WWW-Authenticate", "Basic realm=\"Vencejo\", charset=\"UTF-8\"");
            responder(response, HttpServletResponse.SC_UNAUTHORIZED, "Hace falta usuario y contraseña para usar la demo.");
            return;
        }
        // Sin contraseña y sin haber abierto la demo a propósito: solo lectura (salvo el portal, ver punto 3).
        // Se usa la expresión estricta de rutas libres para que /api/portal/../onboarding/empezar no se cuele.
        if (credencialEsperada == null && !demoAbierta && !esLectura(request.getMethod())
                && !RUTAS_SIN_CONTRASENA.matcher(ruta).matches()) {
            log.warn("Cambio rechazado (sin contraseña configurada): {} {} desde {}", request.getMethod(), ruta,
                    ipDelCliente(request));
            responder(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                    "Esta instalación no tiene contraseña, así que de momento solo se pueden consultar datos. "
                    + "Para poder hacer cambios, configura DEMO_USUARIO y DEMO_CLAVE (o DEMO_ABIERTA=true si es "
                    + "una demo pública).");
            return;
        }
        long longitud = request.getContentLengthLong();
        if (longitud > MAX_CUERPO_BYTES) {
            responder(response, HttpServletResponse.SC_REQUEST_ENTITY_TOO_LARGE, MENSAJE_DEMASIADO_GRANDE);
            return;
        }
        if (longitud < 0) {
            // Sin Content-Length (p. ej. "chunked") no sabemos el tamaño de antemano: se corta al leerlo
            request = new CuerpoLimitadoRequest(request, MAX_CUERPO_BYTES);
        }
        if (!esLectura(request.getMethod())) {
            String ip = ipDelCliente(request);
            boolean permitido = RUTAS_CARAS.contains(ruta) ? caras.permitir(ip) && escrituras.permitir(ip)
                                                           : escrituras.permitir(ip);
            if (!permitido) {
                demasiadas(request, response, ruta);
                return;
            }
        }
        try {
            chain.doFilter(request, response);
        } catch (IOException | ServletException e) {
            // Normalmente ApiExceptionHandler ya convierte el cuerpo excesivo en 413. Esto es la red de
            // seguridad por si alguien lee el cuerpo fuera de un controlador y la excepción llega hasta aquí.
            if (!causadoPorCuerpoGrande(e) || response.isCommitted()) {
                throw e;
            }
            response.reset();
            responder(response, HttpServletResponse.SC_REQUEST_ENTITY_TOO_LARGE, MENSAJE_DEMASIADO_GRANDE);
        }
    }

    /** ¿Está CuerpoDemasiadoGrandeException en la cadena de causas? (Spring suele envolverla). */
    public static boolean causadoPorCuerpoGrande(Throwable e) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof CuerpoLimitadoRequest.CuerpoDemasiadoGrandeException) {
                return true;
            }
        }
        return false;
    }

    private static void demasiadas(HttpServletRequest request, HttpServletResponse response, String ruta)
            throws IOException {
        log.warn("Límite de peticiones superado: {} {} desde {}", request.getMethod(), ruta, ipDelCliente(request));
        response.setHeader("Retry-After", "60");
        responder(response, 429, "Demasiadas acciones seguidas. Espera un minuto y vuelve a intentarlo.");
    }

    private static boolean esLectura(String metodo) {
        return "GET".equals(metodo) || "HEAD".equals(metodo) || "OPTIONS".equals(metodo);
    }

    /** Compara en tiempo constante (MessageDigest.isEqual) para no dar pistas a quien prueba contraseñas. */
    boolean credencialCorrecta(String cabecera) {
        if (cabecera == null || !cabecera.regionMatches(true, 0, "Basic ", 0, 6)) {
            return false;
        }
        try {
            byte[] recibida = Base64.getDecoder().decode(cabecera.substring(6).trim());
            return MessageDigest.isEqual(recibida, credencialEsperada);
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    /**
     * En Render la petición llega a través de su proxy, así que la IP "real" del visitante viene en una
     * cabecera. Si no hay ninguna (en local), se usa la de la conexión. Un atacante podría falsear
     * X-Forwarded-For para estrenar IP en cada petición: para eso está el límite global del limitador.
     */
    static String ipDelCliente(HttpServletRequest request) {
        String ip = request.getHeader("True-Client-IP");
        if (ip == null || ip.isBlank()) {
            String reenviada = request.getHeader("X-Forwarded-For");
            ip = reenviada == null ? null : reenviada.split(",")[0];
        }
        if (ip == null || ip.isBlank()) {
            ip = request.getRemoteAddr();
        }
        ip = ip.strip();
        return ip.length() > 64 ? ip.substring(0, 64) : ip;
    }

    private static void responder(HttpServletResponse response, int estado, String mensaje) throws IOException {
        response.setStatus(estado);
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write("{\"mensaje\":\"" + mensaje + "\"}");
    }
}
