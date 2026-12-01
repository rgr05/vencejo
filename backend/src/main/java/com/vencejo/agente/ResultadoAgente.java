package com.vencejo.agente;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Resumen de una ejecución del agente, para enseñarlo en pantalla.
 *
 * @param modo            "Ollama (qwen2.5:3b)" o "Solo reglas"
 * @param avisoModo       por qué no se usó la IA, si no se usó (null si todo fue bien)
 * @param pedidosNuevos   borradores creados
 * @param pedidosAmpliados borradores que ya existían y a los que se han añadido productos
 */
public record ResultadoAgente(String disparador, LocalDateTime ejecutadoEn, String modo, String avisoModo,
                              int productosEnStockBajo, int productosYaEnPedido,
                              List<Long> pedidosNuevos, List<Long> pedidosAmpliados, int lineasPropuestas,
                              List<String> productosSinDistribuidora) {

    public String resumen() {
        if (lineasPropuestas == 0) {
            return productosEnStockBajo == 0
                    ? "No hay productos en stock bajo: nada que pedir."
                    : "Todos los productos en stock bajo ya están en algún pedido.";
        }
        return "He preparado " + lineasPropuestas + (lineasPropuestas == 1 ? " línea" : " líneas") + " en "
                + (pedidosNuevos.size() + pedidosAmpliados.size()) + " borrador(es) de pedido. Revísalos y apruébalos.";
    }
}
