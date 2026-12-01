package com.vencejo.distribuidora;

import java.time.Duration;
import java.util.Arrays;
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Hace de distribuidora FALSA: en la demo no se envía ningún correo ni se llama a nadie.
 *
 * - Al recibir un pedido responde con un número de pedido, como haría una distribuidora real.
 * - La entrega tarda unos segundos (configurable) en vez de días, para verlo en directo.
 *
 * El día que haya una distribuidora real, se sustituye esta clase por otra que hable con su API o le
 * mande un email, y el resto de Vencejo no cambia.
 */
@Component
public class DistribuidoraSimulada {

    private static final Logger log = LoggerFactory.getLogger(DistribuidoraSimulada.class);

    private final Duration tiempoDeEntrega;

    public DistribuidoraSimulada(@Value("${vencejo.distribuidora-simulada.segundos-entrega:20}") long segundos) {
        this.tiempoDeEntrega = Duration.ofSeconds(segundos);
    }

    /** "Envía" el pedido y devuelve la referencia que nos da la distribuidora, p. ej. SIN-48213. */
    public String recibirPedido(Long pedidoId, String distribuidoraNombre) {
        String referencia = iniciales(distribuidoraNombre) + "-" + ThreadLocalRandom.current().nextInt(10_000, 100_000);
        log.info("Distribuidora simulada «{}» acepta el pedido {} con referencia {}", distribuidoraNombre, pedidoId, referencia);
        return referencia;
    }

    /** Cuánto tarda en llegar un pedido enviado. */
    public Duration tiempoDeEntrega() {
        return tiempoDeEntrega;
    }

    /** "Suministros Industriales Norte" → "SIN". Sirve para las referencias de pedido. */
    public static String iniciales(String nombre) {
        String letras = Arrays.stream(nombre.split("[\\s-]+"))
                .filter(palabra -> palabra.length() > 2) // salta "y", "de"...
                .map(palabra -> palabra.substring(0, 1).toUpperCase())
                .collect(Collectors.joining());
        return letras.isEmpty() ? "DIS" : letras.substring(0, Math.min(3, letras.length()));
    }
}
