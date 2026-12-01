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
}
