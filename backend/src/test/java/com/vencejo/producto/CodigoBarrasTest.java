package com.vencejo.producto;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class CodigoBarrasTest {

    @Test
    void aceptaEan13ValidoYQuitaEspacios() {
        assertThat(CodigoBarras.normalizar("  4006381333931 ")).isEqualTo("4006381333931");
    }

    @Test
    void aceptaEan8() {
        assertThat(CodigoBarras.normalizar("96385074")).isEqualTo("96385074");
    }

    @Test
    void convierteUpcAEnEan13() {
        // El mismo producto leído como UPC-A (12) o como EAN-13 (13) debe dar el mismo código
        assertThat(CodigoBarras.normalizar("036000291452")).isEqualTo("0036000291452");
        assertThat(CodigoBarras.normalizar("0036000291452")).isEqualTo("0036000291452");
    }

    @Test
    void rechazaDigitoDeControlIncorrecto() {
        assertThatThrownBy(() -> CodigoBarras.normalizar("4006381333932"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("no es válido");
    }

    @Test
    void aceptaCodigosInternosConLetrasEnMayusculas() {
        assertThat(CodigoBarras.normalizar("tor-440")).isEqualTo("TOR-440");
    }

    @Test
    void rechazaCaracteresPeligrososYLongitudes() {
        assertThatThrownBy(() -> CodigoBarras.normalizar("<script>")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> CodigoBarras.normalizar("12 34")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> CodigoBarras.normalizar("ab")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> CodigoBarras.normalizar("A".repeat(33))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> CodigoBarras.normalizar(null)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void vacioEsSinCodigo() {
        assertThat(CodigoBarras.normalizarOpcional("  ")).isNull();
        assertThat(CodigoBarras.normalizarOpcional(null)).isNull();
    }
}
