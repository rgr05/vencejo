package com.vencejo.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.Set;

import org.junit.jupiter.api.Test;

class EnlacePortalTest {

    @Test
    void cadaEnlaceEsDistintoYTieneElFormatoEsperado() {
        Set<String> vistos = new HashSet<>();
        for (int i = 0; i < 1000; i++) {
            String secreto = EnlacePortal.nuevoSecreto();
            assertThat(EnlacePortal.tieneFormatoValido(secreto)).isTrue();
            assertThat(vistos.add(secreto)).isTrue();
        }
    }

    @Test
    void laHuellaEsEstableYNoDejaVerElSecreto() {
        String secreto = EnlacePortal.nuevoSecreto();

        assertThat(EnlacePortal.huella(secreto)).hasSize(64).isEqualTo(EnlacePortal.huella(secreto))
                .doesNotContain(secreto);
    }

    @Test
    void loQueNoTieneFormatoNiSeBusca() {
        assertThat(EnlacePortal.tieneFormatoValido(null)).isFalse();
        assertThat(EnlacePortal.tieneFormatoValido("")).isFalse();
        assertThat(EnlacePortal.tieneFormatoValido("corto")).isFalse();
        assertThat(EnlacePortal.tieneFormatoValido("' OR 1=1 --" + "x".repeat(32))).isFalse();
    }

    @Test
    void limpiaLosTextosQueEscribeLaDistribuidora() {
        assertThat(PortalService.limpiar("  Sale\u0000 mañana \n por la tarde  ")).isEqualTo("Sale  mañana \n por la tarde");
        assertThat(PortalService.limpiar("   ")).isNull();
        assertThat(PortalService.limpiar(null)).isNull();
    }
}
