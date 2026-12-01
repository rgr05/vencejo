package com.vencejo.panel;

import java.time.LocalDate;

/** Unidades vendidas (salidas) y recibidas (entradas) en un día, para el gráfico del panel. */
public record ActividadDia(LocalDate dia, int salidas, int entradas) {}
