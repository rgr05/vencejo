package com.vencejo.movimiento;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.context.ApplicationEventPublisher;

import com.vencejo.comun.NoEncontradoException;
import com.vencejo.comun.ReglaNegocioException;
import com.vencejo.producto.EstadoStock;
import com.vencejo.producto.Producto;

import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityNotFoundException;
import jakarta.persistence.LockModeType;

/**
 * Pruebas unitarias: no arrancan Spring ni tocan la base de datos.
 * Los repositorios se sustituyen por "mocks" (objetos falsos de Mockito).
 */
class StockServiceTest {

    private EntityManager entityManager;
    private MovimientoRepository movimientoRepository;
    private ApplicationEventPublisher eventos;
    private StockService service;
    private Producto tornillos;

    @BeforeEach
    void preparar() {
        entityManager = mock(EntityManager.class);
        movimientoRepository = mock(MovimientoRepository.class);
        eventos = mock(ApplicationEventPublisher.class);
        service = new StockService(entityManager, movimientoRepository, eventos);

        // Stock mínimo 5, objetivo 15, y empezamos con 8 cajas
        tornillos = new Producto("TOR-440", "Tornillo 4x40", "Tornillería", "caja", 5, 15, 1L);
        tornillos.cambiarStock(8);
        when(entityManager.getReference(Producto.class, 1L)).thenReturn(tornillos);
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

    @Test
    void siElProductoYaEstabaCargadoSeReleeBajoBloqueoAntesDeCalcular() {
        // El producto está en memoria con 8 cajas (como tras el findAll de la simulación),
        // pero otra venta ya guardada dejó 6 en la base de datos. El refresh con bloqueo lo relee.
        doAnswer(inv -> {
            tornillos.cambiarStock(6);
            return null;
        }).when(entityManager).refresh(tornillos, LockModeType.PESSIMISTIC_WRITE);

        service.registrar(1L, TipoMovimiento.SALIDA, 2, "Venta");

        InOrder orden = inOrder(entityManager, movimientoRepository);
        orden.verify(entityManager).flush();
        orden.verify(entityManager).refresh(tornillos, LockModeType.PESSIMISTIC_WRITE);
        orden.verify(movimientoRepository).save(any());
        assertThat(tornillos.getStockActual()).isEqualTo(4); // 6 reales - 2, no 8 - 2
        // Con el stock real sí cruza el mínimo (6 -> 4), así que se avisa al agente
        verify(eventos).publishEvent(new StockService.ProductoEntroEnStockBajo(tornillos.getId()));
    }

    @Test
    void elStockReleidoEsElQueDecideSiHaySuficiente() {
        doAnswer(inv -> {
            tornillos.cambiarStock(1);
            return null;
        }).when(entityManager).refresh(tornillos, LockModeType.PESSIMISTIC_WRITE);

        assertThatThrownBy(() -> service.registrar(1L, TipoMovimiento.SALIDA, 3, "Venta"))
                .isInstanceOf(ReglaNegocioException.class)
                .hasMessageContaining("hay 1");
        verify(movimientoRepository, never()).save(any());
    }

    @Test
    void unProductoQueNoExisteDaNoEncontrado() {
        Producto fantasma = mock(Producto.class);
        when(entityManager.getReference(Producto.class, 99L)).thenReturn(fantasma);
        doThrow(new EntityNotFoundException("no row")).when(entityManager)
                .refresh(fantasma, LockModeType.PESSIMISTIC_WRITE);

        assertThatThrownBy(() -> service.registrar(99L, TipoMovimiento.ENTRADA, 1, "Recepción"))
                .isInstanceOf(NoEncontradoException.class)
                .hasMessageContaining("99");
    }
}
