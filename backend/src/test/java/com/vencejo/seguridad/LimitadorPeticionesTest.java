package com.vencejo.seguridad;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.atomic.AtomicLong;

import org.junit.jupiter.api.Test;

class LimitadorPeticionesTest {

    private final AtomicLong ahora = new AtomicLong(0);

    @Test
    void cortaAlSuperarElLimitePorIpYSeReiniciaCadaMinuto() {
        LimitadorPeticiones limitador = new LimitadorPeticiones(3, 100, ahora::get);

        assertThat(limitador.permitir("1.1.1.1")).isTrue();
        assertThat(limitador.permitir("1.1.1.1")).isTrue();
        assertThat(limitador.permitir("1.1.1.1")).isTrue();
        assertThat(limitador.permitir("1.1.1.1")).isFalse();
        // Otra IP tiene su propio contador
        assertThat(limitador.permitir("2.2.2.2")).isTrue();

        ahora.set(60_000); // pasa un minuto
        assertThat(limitador.permitir("1.1.1.1")).isTrue();
    }

    @Test
    void elLimiteGlobalFrenaAQuienCambiaDeIpEnCadaPeticion() {
        LimitadorPeticiones limitador = new LimitadorPeticiones(3, 5, ahora::get);

        for (int i = 0; i < 5; i++) {
            assertThat(limitador.permitir("10.0.0." + i)).isTrue();
        }
        assertThat(limitador.permitir("10.0.0.99")).isFalse();
    }

    @Test
    void unaIpInsistiendoNoGastaElCupoGlobalDeLasDemas() {
        int maxPorClave = 3;
        LimitadorPeticiones limitador = new LimitadorPeticiones(maxPorClave, 10, ahora::get);

        // Una sola IP hace muchísimas más peticiones que su límite (y que el global)
        for (int i = 0; i < maxPorClave * 20; i++) {
            limitador.permitir("6.6.6.6");
        }
        assertThat(limitador.permitir("6.6.6.6")).isFalse();

        // Las rechazadas por su límite no cuentan para el total: el resto sigue entrando
        assertThat(limitador.permitir("7.7.7.7")).isTrue();
        assertThat(limitador.permitir("8.8.8.8")).isTrue();
    }
}
