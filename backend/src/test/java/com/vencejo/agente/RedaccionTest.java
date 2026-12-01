package com.vencejo.agente;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.vencejo.distribuidora.OfertaCatalogo;
import com.vencejo.panel.AvisoStock;

class RedaccionTest {

    @Test
    void explicaElPedidoComoEnElDocumentoDeLaDemo() {
        AvisoStock tornillos = new AvisoStock(1L, "TOR-440", "Tornillo madera 4x40 (caja 100)", "Tornillería", "caja",
                3, 5, 15, 12, 1L);
        OfertaCatalogo norte = PlanificadorReposicionTest.oferta(1L, "Suministros Industriales Norte", "4.20", 6, 1);
        LineaPropuesta linea = new LineaPropuesta(tornillos, norte, 12, "es tu distribuidora preferida", "Reglas");

        String texto = Redaccion.explicarPorReglas(List.of(linea));

        assertThat(texto).isEqualTo("""
                Propongo pedir 1 producto a Suministros Industriales Norte, que entrega en 1 día.
                - Tornillo madera 4x40 (caja 100): quedan 3 cajas y el mínimo es 5. Pido 12 cajas (2 lotes de 6) para llegar a 15.""");
    }

    @Test
    void pluralesDeLasUnidades() {
        assertThat(Redaccion.unidades(1, "caja")).isEqualTo("1 caja");
        assertThat(Redaccion.unidades(3, "caja")).isEqualTo("3 cajas");
        assertThat(Redaccion.unidades(2, "par")).isEqualTo("2 pares");
        assertThat(Redaccion.unidades(24, "pack")).isEqualTo("24 packs");
        assertThat(Redaccion.unidades(5, "ud")).isEqualTo("5 ud");
    }

    @Test
    void conLoteDeUnoNoHablaDeLotesYConUnaUnidadUsaSingular() {
        AvisoStock martillo = new AvisoStock(8L, "MAR-500", "Martillo carpintero 500 g", "Herramientas", "ud", 1, 2, 6, 5, 1L);
        OfertaCatalogo norte = PlanificadorReposicionTest.oferta(1L, "Suministros Industriales Norte", "9.50", 1, 1);

        assertThat(Redaccion.linea(new LineaPropuesta(martillo, norte, 5, "", "Reglas")))
                .isEqualTo("- Martillo carpintero 500 g: queda 1 ud y el mínimo es 2. Pido 5 ud para llegar a 6.");
    }

    @Test
    void eurosEnFormatoEspanol() {
        assertThat(Redaccion.euros(new java.math.BigDecimal("46.8"))).isEqualTo("46,80 €");
    }

    @Test
    void conPrevisionDeTemporadaLoExplica() {
        AvisoStock radiador = new AvisoStock(40L, "RAD-2000", "Radiador de aceite 2000 W", "Climatización", "ud", 4, 5, 12, 8, 3L);
        OfertaCatalogo sur = PlanificadorReposicionTest.oferta(3L, "Electro-Fontanería Sur", "34.50", 1, 3);
        LineaPropuesta linea = new LineaPropuesta(radiador, sur, 8, "", "Reglas",
                "Previsión para diciembre: alrededor de 16 ud (2,3 veces más que un mes normal).");

        assertThat(Redaccion.linea(linea)).isEqualTo("- Radiador de aceite 2000 W: quedan 4 ud; para esta temporada conviene "
                + "tener al menos 5. Pido 8 ud para llegar a 12. Previsión para diciembre: alrededor de 16 ud "
                + "(2,3 veces más que un mes normal).");
    }
}
