package com.vencejo.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;

import com.vencejo.distribuidora.CatalogoRepository;
import com.vencejo.distribuidora.DistribuidoraRepository;
import com.vencejo.pedido.PedidoRepository;

/** La distribuidora debe ver el nombre que la tienda puso al darse de alta, no el de la demo. */
class NombreTiendaPortalTest {

    private PortalService servicioConNombreEnBd(Optional<String> nombre) {
        JdbcClient jdbc = mock(JdbcClient.class, RETURNS_DEEP_STUBS);
        when(jdbc.sql(anyString()).query(String.class).optional()).thenReturn(nombre);
        return new PortalService(mock(DistribuidoraRepository.class), mock(PedidoRepository.class),
                mock(CatalogoRepository.class), jdbc, "Ferretería El Tornillo");
    }

    @Test
    void usaElNombreDeLaTienda() {
        assertThat(servicioConNombreEnBd(Optional.of("Ultramarinos Carmen")).nombreDeLaTienda())
                .isEqualTo("Ultramarinos Carmen");
    }

    @Test
    void sinTiendaUsaElDeLaConfiguracion() {
        assertThat(servicioConNombreEnBd(Optional.empty()).nombreDeLaTienda()).isEqualTo("Ferretería El Tornillo");
        assertThat(servicioConNombreEnBd(Optional.of("  ")).nombreDeLaTienda()).isEqualTo("Ferretería El Tornillo");
    }
}
