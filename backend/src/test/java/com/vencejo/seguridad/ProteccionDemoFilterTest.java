package com.vencejo.seguridad;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Base64;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import com.vencejo.comun.ApiExceptionHandler;

class ProteccionDemoFilterTest {

    private MockHttpServletResponse pasar(ProteccionDemoFilter filtro, MockHttpServletRequest peticion) throws Exception {
        MockHttpServletResponse respuesta = new MockHttpServletResponse();
        filtro.doFilter(peticion, respuesta, new MockFilterChain());
        return respuesta;
    }

    private static String basic(String usuario, String clave) {
        return "Basic " + Base64.getEncoder().encodeToString((usuario + ":" + clave).getBytes(StandardCharsets.UTF_8));
    }

    @Test
    void sinClaveConfiguradaLaDemoEstaAbierta() throws Exception {
        // Solo si se ha abierto a propósito (DEMO_ABIERTA=true)
        var filtro = new ProteccionDemoFilter("", "", 60, 6, 120, true);

        assertThat(pasar(filtro, new MockHttpServletRequest("GET", "/api/panel")).getStatus()).isEqualTo(200);
        assertThat(pasar(filtro, new MockHttpServletRequest("POST", "/api/onboarding/empezar")).getStatus())
                .isEqualTo(200);
    }

    @Test
    void sinClaveNiDemoAbiertaNoDejaCambiarDatos() throws Exception {
        var filtro = new ProteccionDemoFilter("", "", 60, 6, 120, false);

        MockHttpServletResponse empezar = pasar(filtro, new MockHttpServletRequest("POST", "/api/onboarding/empezar"));
        assertThat(empezar.getStatus()).isEqualTo(503);
        assertThat(empezar.getContentAsString()).contains("DEMO_USUARIO", "DEMO_CLAVE");
        for (String metodo : new String[] {"PUT", "DELETE", "PATCH"}) {
            assertThat(pasar(filtro, new MockHttpServletRequest(metodo, "/api/productos/1")).getStatus())
                    .as(metodo).isEqualTo(503);
        }
        // Disfrazar la ruta como si fuera del portal tampoco sirve
        assertThat(pasar(filtro, new MockHttpServletRequest("POST", "/api/portal/../onboarding/empezar")).getStatus())
                .isEqualTo(503);
    }

    @Test
    void sinClaveNiDemoAbiertaSeSiguePudiendoLeer() throws Exception {
        var filtro = new ProteccionDemoFilter("", "", 60, 6, 120, false);

        for (String metodo : new String[] {"GET", "HEAD", "OPTIONS"}) {
            assertThat(pasar(filtro, new MockHttpServletRequest(metodo, "/api/panel")).getStatus())
                    .as(metodo).isEqualTo(200);
        }
        assertThat(pasar(filtro, new MockHttpServletRequest("GET", "/api/salud")).getStatus()).isEqualTo(200);
    }

    @Test
    void sinClaveNiDemoAbiertaElPortalDeDistribuidorasSigueFuncionando() throws Exception {
        var filtro = new ProteccionDemoFilter("", "", 60, 6, 120, false);
        var cadena = new MockFilterChain();

        filtro.doFilter(new MockHttpServletRequest("POST", "/api/portal/pedidos/7/confirmar"),
                new MockHttpServletResponse(), cadena);

        assertThat(cadena.getRequest()).as("la petición llega al siguiente filtro").isNotNull();
    }

    @Test
    void conClavePideUsuarioYContrasenaSalvoEnLaComprobacionDeSalud() throws Exception {
        var filtro = new ProteccionDemoFilter("raul", "secreta", 60, 6, 120, false);

        MockHttpServletResponse sinCredencial = pasar(filtro, new MockHttpServletRequest("GET", "/"));
        assertThat(sinCredencial.getStatus()).isEqualTo(401);
        assertThat(sinCredencial.getHeader("WWW-Authenticate")).startsWith("Basic");

        var mala = new MockHttpServletRequest("GET", "/api/panel");
        mala.addHeader("Authorization", basic("raul", "otra"));
        assertThat(pasar(filtro, mala).getStatus()).isEqualTo(401);

        var buena = new MockHttpServletRequest("GET", "/api/panel");
        buena.addHeader("Authorization", basic("raul", "secreta"));
        assertThat(pasar(filtro, buena).getStatus()).isEqualTo(200);

        assertThat(pasar(filtro, new MockHttpServletRequest("GET", "/api/salud")).getStatus()).isEqualTo(200);

        // Con contraseña, quien la sabe puede cambiar datos aunque DEMO_ABIERTA no esté activada
        var cambio = new MockHttpServletRequest("POST", "/api/onboarding/empezar");
        cambio.addHeader("Authorization", basic("raul", "secreta"));
        assertThat(pasar(filtro, cambio).getStatus()).isEqualTo(200);
    }

    @Test
    void limitaLasAccionesCarasPorIp() throws Exception {
        var filtro = new ProteccionDemoFilter("", "", 60, 2, 120, true);

        for (int i = 0; i < 2; i++) {
            assertThat(pasar(filtro, new MockHttpServletRequest("POST", "/api/agente/ejecutar")).getStatus()).isEqualTo(200);
        }
        MockHttpServletResponse tercera = pasar(filtro, new MockHttpServletRequest("POST", "/api/agente/ejecutar"));
        assertThat(tercera.getStatus()).isEqualTo(429);
        assertThat(tercera.getContentAsString()).contains("mensaje");
        // Leer sigue funcionando
        assertThat(pasar(filtro, new MockHttpServletRequest("GET", "/api/pedidos")).getStatus()).isEqualTo(200);
    }

    @Test
    void rechazaCuerposDemasiadoGrandes() throws Exception {
        var filtro = new ProteccionDemoFilter("", "", 60, 6, 120, true);
        var enorme = new MockHttpServletRequest("POST", "/api/productos");
        enorme.setContent(new byte[(int) ProteccionDemoFilter.MAX_CUERPO_BYTES + 1]);

        assertThat(pasar(filtro, enorme).getStatus()).isEqualTo(413);
    }

    @Test
    void usaLaIpQueIndicaElProxy() {
        var peticion = new MockHttpServletRequest("POST", "/api/movimientos");
        peticion.addHeader("X-Forwarded-For", "203.0.113.7, 10.0.0.1");
        assertThat(ProteccionDemoFilter.ipDelCliente(peticion)).isEqualTo("203.0.113.7");

        peticion.addHeader("True-Client-IP", "198.51.100.4");
        assertThat(ProteccionDemoFilter.ipDelCliente(peticion)).isEqualTo("198.51.100.4");
    }

    @Test
    void elPortalNoPideLaContrasenaDeLaDemoPeroElRestoSi() throws Exception {
        var filtro = new ProteccionDemoFilter("raul", "secreta", 60, 6, 120, false);

        for (String libre : new String[] {"/portal", "/api/portal", "/api/portal/pedidos/7/confirmar",
                                          "/assets/index-AbC123.js", "/favicon.svg"}) {
            assertThat(pasar(filtro, new MockHttpServletRequest("GET", libre)).getStatus()).as(libre).isEqualTo(200);
        }
        // Trucos para colarse en la API de la tienda a través de una ruta "libre": todos piden contraseña
        for (String truco : new String[] {"/api/portal/../pedidos", "/api/portal/%2e%2e/pedidos",
                                          "/api/portal;x=1/../pedidos", "/assets/../api/panel", "/portalx",
                                          "/api/portalx", "/assets/", "/api/pedidos"}) {
            assertThat(pasar(filtro, new MockHttpServletRequest("GET", truco)).getStatus()).as(truco).isEqualTo(401);
        }
    }

    @Test
    void laApiDelPortalTieneSuPropioLimiteTambienAlLeerYNoSeGuardaEnCache() throws Exception {
        var filtro = new ProteccionDemoFilter("", "", 60, 6, 3, true);

        for (int i = 0; i < 3; i++) {
            MockHttpServletResponse ok = pasar(filtro, new MockHttpServletRequest("GET", "/api/portal"));
            assertThat(ok.getStatus()).isEqualTo(200);
            assertThat(ok.getHeader("Cache-Control")).isEqualTo("no-store");
        }
        assertThat(pasar(filtro, new MockHttpServletRequest("GET", "/api/portal")).getStatus()).isEqualTo(429);
        // La tienda no se ve afectada por ese límite
        assertThat(pasar(filtro, new MockHttpServletRequest("GET", "/api/pedidos")).getStatus()).isEqualTo(200);
    }

    /** Como llega una petición "Transfer-Encoding: chunked": con cuerpo pero sin Content-Length. */
    private static MockHttpServletRequest sinLongitud(String metodo, String ruta, byte[] cuerpo) {
        var peticion = new MockHttpServletRequest(metodo, ruta) {
            @Override
            public long getContentLengthLong() {
                return -1;
            }

            @Override
            public int getContentLength() {
                return -1;
            }
        };
        peticion.addHeader("Transfer-Encoding", "chunked");
        peticion.setContent(cuerpo);
        return peticion;
    }

    @Test
    void unCuerpoSinLongitudSeCortaAlPasarDelTope() throws Exception {
        var filtro = new ProteccionDemoFilter("", "", 60, 6, 120, true);
        var enorme = sinLongitud("POST", "/api/onboarding/importar", new byte[(int) ProteccionDemoFilter.MAX_CUERPO_BYTES + 1]);
        var cadena = new MockFilterChain();

        filtro.doFilter(enorme, new MockHttpServletResponse(), cadena);

        // Lo que recibe el controlador es la petición envuelta: leerla entera lanza al pasar del tope
        var recibida = cadena.getRequest();
        assertThat(recibida).isInstanceOf(CuerpoLimitadoRequest.class);
        assertThatThrownBy(() -> recibida.getInputStream().readAllBytes())
                .isInstanceOf(CuerpoLimitadoRequest.CuerpoDemasiadoGrandeException.class);
    }

    @Test
    void unCuerpoSinLongitudPequenoSeLeeEntero() throws Exception {
        var filtro = new ProteccionDemoFilter("", "", 60, 6, 120, true);
        byte[] csv = "sku;nombre\nA1;Tornillos\n".getBytes(StandardCharsets.UTF_8);
        var cadena = new MockFilterChain();

        filtro.doFilter(sinLongitud("POST", "/api/onboarding/importar", csv), new MockHttpServletResponse(), cadena);

        assertThat(cadena.getRequest().getInputStream().readAllBytes()).isEqualTo(csv);
    }

    @Test
    void justoEnElTopeSeLeeYConElLectorDeTextoTambienSeCorta() throws Exception {
        byte[] justo = new byte[(int) ProteccionDemoFilter.MAX_CUERPO_BYTES];
        Arrays.fill(justo, (byte) 'a');
        var exacta = new CuerpoLimitadoRequest(sinLongitud("POST", "/x", justo), ProteccionDemoFilter.MAX_CUERPO_BYTES);
        assertThat(exacta.getInputStream().readAllBytes()).hasSize(justo.length);

        byte[] unoMas = new byte[justo.length + 1];
        Arrays.fill(unoMas, (byte) 'a');
        var grande = new CuerpoLimitadoRequest(sinLongitud("POST", "/x", unoMas), ProteccionDemoFilter.MAX_CUERPO_BYTES);
        assertThatThrownBy(() -> grande.getReader().lines().count())
                .hasRootCauseInstanceOf(CuerpoLimitadoRequest.CuerpoDemasiadoGrandeException.class);
    }

    @Test
    void siLaExcepcionLlegaHastaElFiltroResponde413() throws Exception {
        var filtro = new ProteccionDemoFilter("", "", 60, 6, 120, true);
        var enorme = sinLongitud("POST", "/api/onboarding/importar", new byte[(int) ProteccionDemoFilter.MAX_CUERPO_BYTES * 2]);
        var respuesta = new MockHttpServletResponse();

        filtro.doFilter(enorme, respuesta, (peticion, r) -> peticion.getInputStream().readAllBytes());

        assertThat(respuesta.getStatus()).isEqualTo(413);
        assertThat(respuesta.getContentAsString()).contains("demasiado grande");
    }

    @Test
    void springEnvuelveElCuerpoExcesivoYLaApiResponde413EnEspanol() {
        // Así llega a ApiExceptionHandler cuando un @RequestBody no puede leerse entero
        var envuelta = new HttpMessageNotReadableException("I/O error while reading input message",
                new CuerpoLimitadoRequest.CuerpoDemasiadoGrandeException(ProteccionDemoFilter.MAX_CUERPO_BYTES), null);

        var respuesta = new ApiExceptionHandler().jsonIlegible(envuelta);

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
        assertThat(respuesta.getBody().mensaje()).isEqualTo("La petición es demasiado grande.");
        // Un JSON mal escrito sigue siendo un 400 normal
        assertThat(new ApiExceptionHandler().jsonIlegible(new HttpMessageNotReadableException("x", null, null))
                .getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }
}
