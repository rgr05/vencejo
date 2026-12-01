package com.vencejo.seguridad;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.LongSupplier;

/**
 * Cuenta peticiones por "clave" (normalmente la IP) en ventanas de un minuto.
 *
 * Es el algoritmo más sencillo que existe ("ventana fija"): cada minuto los contadores vuelven a 0.
 * No es perfecto (en el cambio de minuto se pueden colar el doble), pero para frenar abusos en una demo
 * basta, no necesita librerías y gasta muy poca memoria.
 *
 * Además del límite por IP hay uno GLOBAL: si alguien cambia de IP en cada petición, el total sigue acotado.
 */
public class LimitadorPeticiones {

    /** Si hay más IPs distintas que esto en un minuto, no guardamos más (protege la memoria). */
    static final int MAX_CLAVES = 10_000;

    private final int maxPorClave;
    private final int maxGlobal;
    private final LongSupplier reloj;

    private final ConcurrentHashMap<String, AtomicInteger> contadores = new ConcurrentHashMap<>();
    private final AtomicInteger total = new AtomicInteger();
    private volatile long minutoActual;

    public LimitadorPeticiones(int maxPorClave, int maxGlobal) {
        this(maxPorClave, maxGlobal, System::currentTimeMillis);
    }

    LimitadorPeticiones(int maxPorClave, int maxGlobal, LongSupplier reloj) {
        this.maxPorClave = maxPorClave;
        this.maxGlobal = maxGlobal;
        this.reloj = reloj;
        this.minutoActual = reloj.getAsLong() / 60_000;
    }

    /**
     * true si la petición puede pasar; false si esa clave (o el total) ha superado su límite este minuto.
     *
     * El orden importa: primero se mira el límite de la clave y solo las peticiones que lo pasan cuentan
     * para el total. Si no, una sola IP insistiendo (y ya rechazada por su límite) gastaría el cupo global
     * y dejaría sin servicio a todos los demás.
     */
    public boolean permitir(String clave) {
        reiniciarSiCambiaElMinuto();
        AtomicInteger contador = contadores.get(clave);
        if (contador == null) {
            if (contadores.size() >= MAX_CLAVES) {
                return false;
            }
            contador = contadores.computeIfAbsent(clave, k -> new AtomicInteger());
        }
        if (contador.incrementAndGet() > maxPorClave) {
            return false;
        }
        // Si el total se pasa, no devolvemos el hueco gastado en el contador de la clave: con el global
        // lleno no entra nadie hasta el minuto siguiente, y entonces se borran todos los contadores, así
        // que deshacerlo no cambiaría nada y solo añadiría otra operación con riesgo de carreras.
        return total.incrementAndGet() <= maxGlobal;
    }

    private void reiniciarSiCambiaElMinuto() {
        long minuto = reloj.getAsLong() / 60_000;
        if (minuto != minutoActual) {
            synchronized (this) {
                if (minuto != minutoActual) {
                    contadores.clear();
                    total.set(0);
                    minutoActual = minuto;
                }
            }
        }
    }
}
