package com.vencejo.movimiento;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;

import com.vencejo.comun.ReglaNegocioException;
import com.vencejo.producto.EstadoStock;
import com.vencejo.producto.Producto;
import com.vencejo.producto.ProductoRepository;

/**
 * Pruebas unitarias: no arrancan Spring ni tocan la base de datos.
 * Los repositorios se sustituyen por "mocks" (objetos falsos de Mockito).
 */
class StockServiceTest {

    private ProductoRepository productoRepository;
    private MovimientoRepository movimientoRepository;
    private ApplicationEventPublisher eventos;
    private StockService service;
    private Producto tornillos;

    @BeforeEach
    void preparar() {
        productoRepository = mock(ProductoRepository.class);
        movimientoRepository = mock(MovimientoRepository.class);
        eventos = mock(ApplicationEventPublisher.class);
        service = new StockService(productoRepository, movimientoRepository, eventos);

        // Stock mínimo 5, objetivo 15, y empezamos con 8 cajas
        tornillos = new Producto("TOR-440", "Tornillo 4x40", "Tornillería", "caja", 5, 15, 1L);
        tornillos.cambiarStock(8);
        when(productoRepository.findByIdParaActualizar(1L)).thenReturn(Optional.of(tornillos));
        when(movimientoRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void unaVentaRestaStockYPuedeDispararElAviso() {
        service.registrar(1L, TipoMovimiento.SALIDA, 3, "Venta");

        assertThat(tornillos.getStockActual()).isEqualTo(5);
        assertThat(tornillos.getEstado()).isEqualTo(EstadoStock.BAJO); // 5 <= mínimo 5
        // Ha cruzado el mínimo: se avisa al agente
        verify(eventos).publishEvent(new StockService.ProductoEntroEnStockBajo(tornillos.getId()));
    }

    @Test
    void siYaEstabaBajoNoSeAvisaOtraVez() {
        tornillos.cambiarStock(4);
        service.registrar(1L, TipoMovimiento.SALIDA, 1, "Venta");

        verify(eventos, never()).publishEvent(any());
    }

    @Test
    void unaEntradaSumaStock() {
        service.registrar(1L, TipoMovimiento.ENTRADA, 12, "Recepción");

        assertThat(tornillos.getStockActual()).isEqualTo(20);
        assertThat(tornillos.getEstado()).isEqualTo(EstadoStock.OK);
    }

    @Test
    void unAjusteNegativoResta() {
        service.registrar(1L, TipoMovimiento.AJUSTE, -8, "Recuento");

        assertThat(tornillos.getStockActual()).isZero();
        assertThat(tornillos.getEstado()).isEqualTo(EstadoStock.AGOTADO);
    }

    @Test
    void noSePuedeVenderMasDeLoQueHay() {
        assertThatThrownBy(() -> service.registrar(1L, TipoMovimiento.SALIDA, 9, "Venta"))
                .isInstanceOf(ReglaNegocioException.class)
                .hasMessageContaining("Stock insuficiente");

        assertThat(tornillos.getStockActual()).isEqualTo(8);
        verify(movimientoRepository, never()).save(any());
    }

    @Test
    void lasEntradasYSalidasExigenCantidadPositiva() {
        assertThatThrownBy(() -> StockService.calcularVariacion(TipoMovimiento.SALIDA, 0))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> StockService.calcularVariacion(TipoMovimiento.ENTRADA, -2))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
