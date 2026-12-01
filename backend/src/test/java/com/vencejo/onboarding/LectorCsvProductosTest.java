package com.vencejo.onboarding;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.vencejo.onboarding.LectorCsvProductos.Fila;

class LectorCsvProductosTest {

    @Test
    void leeUnCsvDeExcelEnEspanolConPuntoYComaYTildes() {
        String csv = """
                \uFEFFCódigo;Nombre;Categoría;Unidad;Stock;Stock mínimo;Objetivo;Proveedor;Precio compra;Lote
                TOR-440;Tornillo madera 4x40;Tornillería;caja;3;5;15;Suministros Norte;4,20 €;6
                """;
        var resultado = LectorCsvProductos.leer(csv);

        Fila f = resultado.filas().get(0);
        assertThat(f.valida()).isTrue();
        assertThat(f.sku()).isEqualTo("TOR-440");
        assertThat(f.stock()).isEqualTo(3);
        assertThat(f.minimo()).isEqualTo(5);
        assertThat(f.objetivo()).isEqualTo(15);
        assertThat(f.distribuidora()).isEqualTo("Suministros Norte");
        assertThat(f.precio()).isEqualByComparingTo("4.20");
        assertThat(f.lote()).isEqualTo(6);
        assertThat(f.linea()).isEqualTo(2);
    }

    @Test
    void aceptaLoPegadoDesdeExcelConTabuladores() {
        var resultado = LectorCsvProductos.leer("nombre\tstock\nPan de molde\t12\nLeche entera\t30\n");
        assertThat(resultado.filas()).extracting(Fila::nombre).containsExactly("Pan de molde", "Leche entera");
        assertThat(resultado.filas().get(1).stock()).isEqualTo(30);
    }

    @Test
    void soloElNombreEsObligatorioYLoDemasTieneValoresPorDefecto() {
        Fila f = LectorCsvProductos.leer("nombre\nCinta aislante\n").filas().get(0);
        assertThat(f.valida()).isTrue();
        assertThat(f.sku()).isNull(); // lo pone el servicio (PRD-0001...)
        assertThat(f.unidad()).isEqualTo("ud");
        assertThat(f.stock()).isZero();
        assertThat(f.minimo()).isNull();
        assertThat(f.lote()).isEqualTo(1);
    }

    @Test
    void sinObjetivoReponeElDobleDelMinimoOElStockSiEsMayor() {
        var filas = LectorCsvProductos.leer("nombre,stock,minimo\nA,2,5\nB,30,5\n").filas();
        assertThat(filas.get(0).objetivo()).isEqualTo(10);
        assertThat(filas.get(1).objetivo()).isEqualTo(30);
    }

    @Test
    void respetaLasComillasConSeparadoresDentro() {
        Fila f = LectorCsvProductos.leer("nombre,precio,proveedor\n\"Tubo 1,5 m\",\"3,50\",Fontanería Sur\n")
                .filas().get(0);
        assertThat(f.nombre()).isEqualTo("Tubo 1,5 m");
        assertThat(f.precio()).isEqualByComparingTo(new BigDecimal("3.50"));
    }

    @Test
    void marcaLosErroresDeCadaFilaSinPararLaImportacion() {
        String csv = """
                sku;nombre;stock;minimo;objetivo;distribuidora
                A1;;dos;5;2;Norte
                A1;Repetido;1;;;
                """;
        List<Fila> filas = LectorCsvProductos.leer(csv).filas();

        assertThat(filas.get(0).errores()).anyMatch(e -> e.contains("Falta el nombre"))
                .anyMatch(e -> e.contains("no es un número"))
                .anyMatch(e -> e.contains("no puede ser menor"))
                .anyMatch(e -> e.contains("precio de compra"));
        assertThat(filas.get(1).errores()).containsExactly("El código A1 está repetido en el archivo");
    }

    @Test
    void entiendePreciosConMilesEnFormatoEspanol() {
        List<String> errores = new ArrayList<>();
        assertThat(LectorCsvProductos.precio("1.234,50 €", errores)).isEqualByComparingTo("1234.50");
        assertThat(errores).isEmpty();
    }

    @Test
    void rechazaRapidoLosPreciosConExponente() {
        // Sin validar, «1E+60000000» tarda ~30 s en redondearse y «1e-1000000000» lanza ArithmeticException (500)
        for (String raro : List.of("1E+60000000", "1e-1000000000", "1E+1000000000", "2,5e3")) {
            List<String> errores = new ArrayList<>();
            BigDecimal precio = assertTimeoutPreemptively(Duration.ofSeconds(1),
                    () -> LectorCsvProductos.precio(raro, errores));
            assertThat(precio).as(raro).isNull();
            assertThat(errores).as(raro).containsExactly("El precio «" + raro + "» no es un número");
        }
    }

    @Test
    void siguenValiendoLosPreciosNormales() {
        List<String> errores = new ArrayList<>();
        assertThat(LectorCsvProductos.precio("12,5 €", errores)).isEqualByComparingTo("12.50");
        assertThat(LectorCsvProductos.precio("4.20", errores)).isEqualByComparingTo("4.20");
        assertThat(LectorCsvProductos.precio("7", errores)).isEqualByComparingTo("7.00");
        assertThat(LectorCsvProductos.precio("0,333333333333333", errores)).isEqualByComparingTo("0.33");
        assertThat(LectorCsvProductos.precio("99999999", errores)).isEqualByComparingTo("99999999");
        assertThat(errores).isEmpty();

        LectorCsvProductos.precio("123456789", errores);
        LectorCsvProductos.precio("-3", errores);
        assertThat(errores).containsExactly("El precio «123456789» es demasiado grande",
                "El precio no puede ser negativo");
    }

    @Test
    void sinColumnaNombreExplicaComoDebeSerLaCabecera() {
        assertThatThrownBy(() -> LectorCsvProductos.leer("sku;stock\nA;1\n"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("nombre");
    }

    @Test
    void avisaSiSoloHayCabecera() {
        assertThatThrownBy(() -> LectorCsvProductos.leer("nombre;stock\n"))
                .hasMessageContaining("al menos un producto");
    }
}
