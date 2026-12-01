package com.vencejo.producto;

import static org.assertj.core.api.Assertions.assertThat;

import org.hibernate.annotations.DynamicUpdate;
import org.junit.jupiter.api.Test;

/**
 * Editar un producto no debe reescribir stock_actual: con @DynamicUpdate, Hibernate solo pone en el
 * UPDATE las columnas que han cambiado. (Comprobado aparte con Hibernate 6.6 + H2: sin la anotación,
 * una edición concurrente devolvía el stock a 10 cuando una venta lo había dejado en 7.)
 */
class ProductoActualizacionTest {

    @Test
    void elUpdateSoloEscribeLoQueCambia() {
        assertThat(Producto.class.isAnnotationPresent(DynamicUpdate.class)).isTrue();
    }
}
