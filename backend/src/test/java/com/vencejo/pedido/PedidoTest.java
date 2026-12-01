package com.vencejo.pedido;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.vencejo.comun.ReglaNegocioException;
import com.vencejo.distribuidora.Distribuidora;
import com.vencejo.producto.Producto;

/** Las reglas del ciclo de vida de un pedido, sin base de datos. */
class PedidoTest {

    private Pedido pedido;
    private Producto tornillos;

    @BeforeEach
    void preparar() {
        Distribuidora norte = mock(Distribuidora.class);
        when(norte.getPedidoMinimo()).thenReturn(new BigDecimal("60.00"));
        pedido = Pedido.borradorDelAgente(norte);
        tornillos = new Producto("TOR-440", "Tornillo 4x40", "Tornillería", "caja", 5, 15, 1L);
        ReflectionTestUtils.setField(tornillos, "id", 1L);
    }

    @Test
    void elTotalSeRecalculaAlAnadirLineas() {
        pedido.anadirLinea(tornillos, 12, new BigDecimal("4.20"));

        assertThat(pedido.getTotal()).isEqualByComparingTo("50.40");
        assertThat(pedido.llegaAlPedidoMinimo()).isFalse(); // 50,40 € < 60 €
    }

    @Test
    void cicloCompleto() {
        pedido.anadirLinea(tornillos, 12, new BigDecimal("4.20"));

        pedido.aprobar();
        pedido.marcarEnviado("SIN-12345");
        pedido.marcarRecibido();

        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.RECIBIDO);
        assertThat(pedido.getAprobadoEn()).isNotNull();
        assertThat(pedido.getReferenciaDistribuidora()).isEqualTo("SIN-12345");
    }

    @Test
    void unPedidoAprobadoYaNoSeEditaNiSeRechaza() {
        pedido.anadirLinea(tornillos, 12, new BigDecimal("4.20"));
        pedido.aprobar();

        assertThatThrownBy(() -> pedido.rechazar()).isInstanceOf(ReglaNegocioException.class);
        assertThatThrownBy(() -> pedido.anadirLinea(tornillos, 6, BigDecimal.ONE)).isInstanceOf(ReglaNegocioException.class);
    }

    @Test
    void noSeApruebaUnPedidoVacio() {
        assertThatThrownBy(() -> pedido.aprobar()).hasMessageContaining("sin líneas");
    }

    @Test
    void noSeEnviaSinAprobar() {
        pedido.anadirLinea(tornillos, 12, new BigDecimal("4.20"));

        assertThatThrownBy(() -> pedido.marcarEnviado("X")).isInstanceOf(ReglaNegocioException.class);
    }

    @Test
    void noSeRepiteUnProductoEnElMismoPedido() {
        pedido.anadirLinea(tornillos, 12, new BigDecimal("4.20"));

        assertThatThrownBy(() -> pedido.anadirLinea(tornillos, 6, new BigDecimal("4.20")))
                .hasMessageContaining("ya está en el pedido");
    }

    // ---- Portal de distribuidoras ----------------------------------------------------------------------

    private Producto brocas;

    /** Pedido aprobado con dos líneas que espera en el portal: 12 cajas de tornillos y 10 brocas. */
    private void pedidoEnPortal() {
        brocas = new Producto("BRO-6", "Broca 6 mm", "Brocas", "ud", 2, 10, 1L);
        ReflectionTestUtils.setField(brocas, "id", 2L);
        pedido.anadirLinea(tornillos, 12, new BigDecimal("4.20"));
        pedido.anadirLinea(brocas, 10, new BigDecimal("1.50"));
        ReflectionTestUtils.setField(pedido.getLineas().get(0), "id", 101L);
        ReflectionTestUtils.setField(pedido.getLineas().get(1), "id", 102L);
        pedido.aprobar();
        pedido.esperarConfirmacionEnPortal();
    }

    @Test
    void cicloCompletoEnElPortal() {
        pedidoEnPortal();

        pedido.confirmarPorDistribuidora("SIN-77", "Sale mañana a primera hora");
        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.CONFIRMADO);
        pedido.marcarEnviadoPorDistribuidora();
        pedido.marcarRecibido();

        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.RECIBIDO);
        assertThat(pedido.getNotaDistribuidora()).isEqualTo("Sale mañana a primera hora");
    }

    @Test
    void laDistribuidoraPuedeServirMenosPeroNoMas() {
        pedidoEnPortal();

        pedido.ajustarCantidadServida(102L, 6); // solo le quedan 6 brocas
        pedido.ajustarCantidadServida(101L, 0); // y ningún tornillo

        assertThat(pedido.getLineas().get(1).getCantidad()).isEqualTo(6);
        assertThat(pedido.getLineas().get(1).getCantidadSolicitada()).isEqualTo(10);
        assertThat(pedido.getTotal()).isEqualByComparingTo("9.00"); // 6 × 1,50
        assertThatThrownBy(() -> pedido.ajustarCantidadServida(102L, 11)).hasMessageContaining("entre 0 y 10");
        // Volver a lo pedido deja la línea como estaba
        pedido.ajustarCantidadServida(102L, 10);
        assertThat(pedido.getLineas().get(1).getCantidadSolicitada()).isNull();
    }

    @Test
    void noSeConfirmaUnPedidoSinNadaQueServir() {
        pedidoEnPortal();
        pedido.ajustarCantidadServida(101L, 0);
        pedido.ajustarCantidadServida(102L, 0);

        assertThatThrownBy(() -> pedido.confirmarPorDistribuidora("X", null)).hasMessageContaining("No puedo servirlo");
    }

    @Test
    void elRechazoDeLaDistribuidoraQuedaApuntadoConSuMotivo() {
        pedidoEnPortal();

        pedido.rechazarPorDistribuidora("Sin existencias hasta enero");

        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.RECHAZADO);
        assertThat(pedido.getRechazadoPor()).isEqualTo(QuienRechaza.DISTRIBUIDORA);
        assertThatThrownBy(() -> pedido.confirmarPorDistribuidora("X", null)).isInstanceOf(ReglaNegocioException.class);
    }

    @Test
    void elPortalRespetaElOrdenDeLosPasos() {
        pedido.anadirLinea(tornillos, 12, new BigDecimal("4.20"));
        // Un borrador no se puede confirmar desde el portal: antes tiene que aprobarlo la tienda
        assertThatThrownBy(() -> pedido.confirmarPorDistribuidora("X", null)).isInstanceOf(ReglaNegocioException.class);
        pedido.aprobar();
        pedido.esperarConfirmacionEnPortal();
        // Ni se envía sin confirmar, ni lo "envía" la distribuidora simulada
        assertThatThrownBy(() -> pedido.marcarEnviadoPorDistribuidora()).isInstanceOf(ReglaNegocioException.class);
        assertThatThrownBy(() -> pedido.marcarEnviado("SIM-1")).isInstanceOf(ReglaNegocioException.class);
    }

    @Test
    void laTiendaPuedeCancelarUnPedidoDelPortalQueNoSeHaEnviado() {
        pedido.anadirLinea(tornillos, 12, new BigDecimal("4.20"));
        pedido.aprobar();
        pedido.esperarConfirmacionEnPortal();
        // La distribuidora no responde: la tienda lo cancela y deja de estar abierto
        pedido.rechazar();
        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.RECHAZADO);
        assertThat(pedido.getRechazadoPor()).isEqualTo(QuienRechaza.TIENDA);
        // Y la distribuidora ya no puede confirmarlo después
        assertThatThrownBy(() -> pedido.confirmarPorDistribuidora("X", null)).isInstanceOf(ReglaNegocioException.class);
    }

    @Test
    void tambienSeCancelaSiYaEstabaConfirmadoPeroNoEnviado() {
        pedido.anadirLinea(tornillos, 12, new BigDecimal("4.20"));
        pedido.aprobar();
        pedido.esperarConfirmacionEnPortal();
        pedido.confirmarPorDistribuidora("REF-1", null);
        pedido.rechazar();
        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.RECHAZADO);
    }

    @Test
    void unPedidoEnviadoONoDelPortalNoSeCancela() {
        pedido.anadirLinea(tornillos, 12, new BigDecimal("4.20"));
        pedido.aprobar();
        // De la distribuidora simulada: aprobado y fuera del portal, no se cancela
        assertThatThrownBy(() -> pedido.rechazar()).isInstanceOf(ReglaNegocioException.class);
        pedido.marcarEnviado("SIM-1");
        assertThatThrownBy(() -> pedido.rechazar()).isInstanceOf(ReglaNegocioException.class);
    }

    @Test
    void unPedidoDeLaSimuladaNoSeGestionaEnElPortal() {
        pedido.anadirLinea(tornillos, 12, new BigDecimal("4.20"));
        pedido.aprobar();

        assertThatThrownBy(() -> pedido.confirmarPorDistribuidora("X", null)).isInstanceOf(ReglaNegocioException.class);
    }

    @Test
    void unTotalQueNoCabeEnLaBaseDeDatosSeAvisaConClaridad() {
        // 1.000.000 × 150 € = 150 millones: no cabe en NUMERIC(10,2)
        assertThatThrownBy(() -> pedido.anadirLinea(tornillos, 1_000_000, new BigDecimal("150")))
                .isInstanceOf(ReglaNegocioException.class)
                .hasMessageContaining("99.999.999,99");
        // Justo en el máximo sí cabe
        pedido.anadirLinea(tornillos, 1, new BigDecimal("99999999.99"));
        assertThat(pedido.getTotal()).isEqualByComparingTo("99999999.99");
    }
}
