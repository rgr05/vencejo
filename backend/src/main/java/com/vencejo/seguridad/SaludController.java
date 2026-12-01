package com.vencejo.seguridad;

import java.util.Map;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Comprobación de salud para Render: responde al instante y NO toca la base de datos.
 *
 * Antes Render llamaba a /api/panel, que hace varias consultas: con comprobaciones cada pocos segundos,
 * la base de datos de Neon nunca llegaba a "dormirse" y se gastaban horas de cómputo del plan gratis.
 */
@RestController
public class SaludController {

    @GetMapping(ProteccionDemoFilter.RUTA_SALUD)
    public Map<String, String> salud() {
        return Map.of("estado", "ok");
    }
}
