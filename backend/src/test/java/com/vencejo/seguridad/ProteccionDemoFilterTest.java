package com.vencejo.seguridad;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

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
        var filtro = new ProteccionDemoFilter("", "", 60, 6, 120);

        assertThat(pasar(filtro, new MockHttpServletRequest("GET", "/api/panel")).getStatus()).isEqualTo(200);
    }

    @Test
    void conClavePideUsuarioYContrasenaSalvoEnLaComprobacionDeSalud() throws Exception {
        var filtro = new ProteccionDemoFilter("raul", "secreta", 60, 6, 120);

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
    }

    @Test
    void limitaLasAccionesCarasPorIp() throws Exception {
        var filtro = new ProteccionDemoFilter("", "", 60, 2, 120);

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
        var filtro = new ProteccionDemoFilter("", "", 60, 6, 120);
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
        var filtro = new ProteccionDemoFilter("raul", "secreta", 60, 6, 120);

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
        var filtro = new ProteccionDemoFilter("", "", 60, 6, 3);

        for (int i = 0; i < 3; i++) {
            MockHttpServletResponse ok = pasar(filtro, new MockHttpServletRequest("GET", "/api/portal"));
            assertThat(ok.getStatus()).isEqualTo(200);
            assertThat(ok.getHeader("Cache-Control")).isEqualTo("no-store");
        }
        assertThat(pasar(filtro, new MockHttpServletRequest("GET", "/api/portal")).getStatus()).isEqualTo(429);
        // La tienda no se ve afectada por ese límite
        assertThat(pasar(filtro, new MockHttpServletRequest("GET", "/api/pedidos")).getStatus()).isEqualTo(200);
    }
}
