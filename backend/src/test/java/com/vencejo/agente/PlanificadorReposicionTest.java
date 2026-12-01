package com.vencejo.agente;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.vencejo.agente.PlanificadorReposicion.Eleccion;
import com.vencejo.distribuidora.OfertaCatalogo;
import com.vencejo.panel.AvisoStock;

class PlanificadorReposicionTest {

    // Silicona: stock 1, mínimo 4, objetivo 12 → faltan 11
    private final AvisoStock silicona = new AvisoStock(23L, "SIL-BL", "Silicona blanca 280 ml", "Pintura", "ud",
            1, 4, 12, 11, null);

    private final OfertaCatalogo levante = oferta(2L, "Pinturas y Droguería Levante", "3.90", 12, 2);
    private final OfertaCatalogo norte = oferta(1L, "Suministros Industriales Norte", "4.10", 6, 1);

    @Test
    void redondeaHaciaArribaAlLote() {
        assertThat(PlanificadorReposicion.cantidadAPedir(3, 15, 6)).isEqualTo(12);  // faltan 12 → 2 lotes
        assertThat(PlanificadorReposicion.cantidadAPedir(4, 12, 12)).isEqualTo(12); // faltan 8 → 1 caja de 12
        assertThat(PlanificadorReposicion.cantidadAPedir(0, 13, 12)).isEqualTo(24); // faltan 13 → 2 cajas
        assertThat(PlanificadorReposicion.cantidadAPedir(2, 3, 1)).isEqualTo(1);
    }

    @Test
    void siEstaJustoEnElObjetivoPideAlMenosUnLote() {
        assertThat(PlanificadorReposicion.cantidadAPedir(5, 5, 4)).isEqualTo(4);
    }

    @Test
    void usaLaPreferidaSiLaVende() {
        AvisoStock conPreferida = new AvisoStock(23L, "SIL-BL", "Silicona", "Pintura", "ud", 1, 4, 12, 11, 1L);

        Eleccion e = PlanificadorReposicion.elegirPorReglas(conPreferida, List.of(levante, norte));

        assertThat(e.oferta()).isEqualTo(norte);
        assertThat(e.hayQueDecidir()).isFalse();
    }

    @Test
    void sinPreferidaEligeLaMasBarataParaLaCantidadNecesaria() {
        // Levante: 12 uds × 3,90 = 46,80 €. Norte: 12 uds (2 lotes de 6) × 4,10 = 49,20 €
        Eleccion e = PlanificadorReposicion.elegirPorReglas(silicona, List.of(norte, levante));

        assertThat(e.oferta()).isEqualTo(levante);
        assertThat(e.hayQueDecidir()).isTrue(); // aquí podría opinar el LLM
        assertThat(e.motivo()).contains("46,80 €");
    }

    @Test
    void unLoteGrandePuedeHacerMasCaraLaOfertaConMejorPrecioUnitario() {
        // Faltan 2: Levante obliga a pedir 12 (46,80 €); Norte deja pedir 6 (24,60 €)
        AvisoStock casiLleno = new AvisoStock(23L, "SIL-BL", "Silicona", "Pintura", "ud", 3, 4, 5, 2, null);

        Eleccion e = PlanificadorReposicion.elegirPorReglas(casiLleno, List.of(levante, norte));

        assertThat(e.oferta()).isEqualTo(norte);
    }

    static OfertaCatalogo oferta(Long id, String nombre, String precio, int lote, int dias) {
        return new OfertaCatalogo(23L, id, nombre, new BigDecimal(precio), lote, dias, new BigDecimal("60.00"));
    }
}
