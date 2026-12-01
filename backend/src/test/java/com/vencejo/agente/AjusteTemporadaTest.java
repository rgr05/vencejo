package com.vencejo.agente;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionTemplate;

import com.vencejo.distribuidora.CatalogoRepository;
import com.vencejo.distribuidora.DistribuidoraRepository;
import com.vencejo.panel.AvisoRepository;
import com.vencejo.panel.AvisoStock;
import com.vencejo.pedido.PedidoRepository;
import com.vencejo.prevision.CalculadoraPrevision.Cambio;
import com.vencejo.prevision.PrevisionService;
import com.vencejo.prevision.PrevisionService.PrevisionProducto;
import com.vencejo.producto.ProductoRepository;

/** Cómo mezcla el agente sus avisos normales con la previsión de temporada. */
class AjusteTemporadaTest {

    private final PrevisionService prevision = mock(PrevisionService.class);
    private final AgenteReposicion agente = new AgenteReposicion(mock(AvisoRepository.class), mock(PedidoRepository.class),
            mock(CatalogoRepository.class), mock(DistribuidoraRepository.class), mock(ProductoRepository.class),
            mock(AsistenteIA.class), mock(ClienteOllama.class), mock(TransactionTemplate.class), "reglas", 24,
            prevision, true, 90);

    @Test
    void seAdelantaAUnPicoDeTemporadaAunqueNoHayaBajadoDeTuMinimo() {
        // Radiadores: tienes 4 y tu mínimo es 2, pero en diciembre conviene avisar con 5.
        when(prevision.porProducto()).thenReturn(Map.of(40L, prevision(40L, "Radiador", 4, 2, 6, Cambio.SUBIR, 5, 12, 226)));
        Map<Long, String> notas = new HashMap<>();

        List<AvisoStock> avisos = agente.ajustarPorTemporada(List.of(), notas);

        assertThat(avisos).singleElement().satisfies(a -> {
            assertThat(a.stockMinimo()).isEqualTo(5);
            assertThat(a.stockObjetivo()).isEqualTo(12);
            assertThat(a.cantidadSugerida()).isEqualTo(8);
        });
        assertThat(notas.get(40L)).isEqualTo("Previsión para diciembre: alrededor de 16 ud (2,3 veces más que un mes normal).");
    }

    @Test
    void sinPicoDeTemporadaRespetaTusNumeros() {
        // La previsión dice SUBIR, pero no es por temporada (índice 105 %): eso lo decide el usuario, no el agente.
        when(prevision.porProducto()).thenReturn(Map.of(1L, prevision(1L, "Tornillo", 3, 2, 6, Cambio.SUBIR, 4, 9, 105)));

        assertThat(agente.ajustarPorTemporada(List.of(), new HashMap<>())).isEmpty();
    }

    @Test
    void nuncaPideMenosDeLoQueTuConfiguraste() {
        AvisoStock pilas = new AvisoStock(28L, "PIL-AA", "Pilas", "Electricidad", "pack", 0, 6, 24, 24, null);
        // La temporada pide subir el mínimo, pero su objetivo (20) es menor que el tuyo (24): se queda el tuyo.
        when(prevision.porProducto()).thenReturn(Map.of(28L, prevision(28L, "Pilas", 0, 6, 24, Cambio.SUBIR, 8, 20, 140)));
        Map<Long, String> notas = new HashMap<>();

        List<AvisoStock> avisos = agente.ajustarPorTemporada(List.of(pilas), notas);

        assertThat(avisos).containsExactly(pilas);
        assertThat(notas).isEmpty();
    }

    @Test
    void enTemporadaBajaNoTocaNada() {
        AvisoStock ventilador = new AvisoStock(41L, "VEN-40", "Ventilador", "Climatización", "ud", 2, 3, 8, 6, 3L);
        when(prevision.porProducto()).thenReturn(Map.of(41L, prevision(41L, "Ventilador", 2, 3, 8, Cambio.BAJAR, 1, 2, 44)));

        assertThat(agente.ajustarPorTemporada(List.of(ventilador), new HashMap<>())).containsExactly(ventilador);
    }

    @Test
    void siLaPrevisionFallaSigueConLosAvisosNormales() {
        AvisoStock tornillos = new AvisoStock(1L, "TOR-440", "Tornillo", "Tornillería", "caja", 3, 5, 15, 12, 1L);
        when(prevision.porProducto()).thenThrow(new IllegalStateException("base de datos caída"));

        assertThat(agente.ajustarPorTemporada(List.of(tornillos), new HashMap<>())).containsExactly(tornillos);
    }

    private static PrevisionProducto prevision(Long id, String nombre, int stock, int minimo, int objetivo, Cambio cambio,
                                               int minimoSugerido, int objetivoSugerido, int indice) {
        return new PrevisionProducto(id, "SKU-" + id, nombre, "Categoría", "ud", stock, minimo, objetivo, 3L, 3,
                cambio, minimoSugerido, objetivoSugerido, "diciembre", 16, true, indice, List.of(), "explicación");
    }
}
