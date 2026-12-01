package com.vencejo.agente;

import java.util.concurrent.atomic.AtomicReference;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import com.vencejo.movimiento.StockService.ProductoEntroEnStockBajo;

/**
 * Cuándo se despierta el agente (paso 1 del flujo):
 *
 * - Tras una venta que deja un producto en stock bajo. No se ejecuta en el mismo momento: se apunta
 *   "hay trabajo" y unos segundos después se ejecuta UNA vez, aunque hayan sido 10 ventas seguidas.
 *   Así la venta no espera al LLM.
 * - Una vez al día (por defecto a las 8:00), por si acaso.
 * - Al arrancar la aplicación, para que la demo tenga borradores desde el principio.
 * - Y a mano, desde el botón "Revisar ahora" (AgenteController).
 */
@Component
public class DisparadoresAgente {

    private final AgenteReposicion agente;
    /** null = no hay trabajo; si no, el motivo por el que hay que despertar al agente. */
    private final AtomicReference<String> hayTrabajo = new AtomicReference<>();

    public DisparadoresAgente(AgenteReposicion agente) {
        this.agente = agente;
    }

    /** AFTER_COMMIT: solo cuenta si la venta se ha guardado de verdad. */
    @TransactionalEventListener
    public void alEntrarEnStockBajo(ProductoEntroEnStockBajo evento) {
        hayTrabajo.set("Un producto ha bajado del mínimo");
    }

    @EventListener(ApplicationReadyEvent.class)
    public void alArrancar() {
        hayTrabajo.set("Arranque de la aplicación");
    }

    @Scheduled(fixedDelayString = "${vencejo.agente.espera-tras-venta-ms:5000}")
    public void ejecutarSiHayTrabajo() {
        String motivo = hayTrabajo.getAndSet(null);
        if (motivo != null) {
            agente.ejecutar(motivo);
        }
    }

    @Scheduled(cron = "${vencejo.agente.revision-diaria:0 0 8 * * *}")
    public void revisionDiaria() {
        agente.ejecutar("Revisión diaria");
    }
}
