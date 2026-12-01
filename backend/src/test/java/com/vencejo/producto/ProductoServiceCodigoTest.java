package com.vencejo.producto;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.vencejo.comun.NoEncontradoException;
import com.vencejo.comun.ReglaNegocioException;
import com.vencejo.movimiento.StockService;

class ProductoServiceCodigoTest {

    private ProductoRepository repository;
    private ProductoService service;
    private Producto martillo;
    private Producto tornillos;

    @BeforeEach
    void preparar() {
        repository = mock(ProductoRepository.class);
        service = new ProductoService(repository, mock(StockService.class), 1000);
        martillo = producto(1L, "MAR-500", "Martillo");
        tornillos = producto(2L, "TOR-440", "Tornillos");
        martillo.asignarCodigoBarras("2000000000015");
        when(repository.findById(1L)).thenReturn(Optional.of(martillo));
        when(repository.findById(2L)).thenReturn(Optional.of(tornillos));
        when(repository.findByCodigoBarras("2000000000015")).thenReturn(Optional.of(martillo));
        when(repository.findByCodigoBarras("4006381333931")).thenReturn(Optional.empty());
    }

    @Test
    void encuentraElProductoAlEscanear() {
        assertThat(service.buscarPorCodigo(" 2000000000015 ")).isSameAs(martillo);
    }

    @Test
    void codigoDesconocidoDa404() {
        assertThatThrownBy(() -> service.buscarPorCodigo("4006381333931"))
                .isInstanceOf(NoEncontradoException.class);
    }

    @Test
    void asignaUnCodigoLibre() {
        service.asignarCodigo(2L, "4006381333931");
        assertThat(tornillos.getCodigoBarras()).isEqualTo("4006381333931");
    }

    @Test
    void noDejaRepetirElCodigoDeOtroProducto() {
        assertThatThrownBy(() -> service.asignarCodigo(2L, "2000000000015"))
                .isInstanceOf(ReglaNegocioException.class)
                .hasMessageContaining("Martillo");
    }

    @Test
    void reasignarElMismoCodigoAlMismoProductoNoFalla() {
        service.asignarCodigo(1L, "2000000000015");
        assertThat(martillo.getCodigoBarras()).isEqualTo("2000000000015");
    }

    @Test
    void vacioQuitaElCodigo() {
        service.asignarCodigo(1L, "");
        assertThat(martillo.getCodigoBarras()).isNull();
    }

    private static Producto producto(Long id, String sku, String nombre) {
        Producto p = new Producto(sku, nombre, "Cat", "ud", 1, 5, null);
        ReflectionTestUtils.setField(p, "id", id);
        return p;
    }
}
