package com.vencejo.agente;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/agente")
public class AgenteController {

    public record EstadoAgente(boolean iaActivada, ClienteOllama.EstadoOllama ollama, ResultadoAgente ultimaEjecucion) {}

    public record RespuestaEjecucion(String resumen, ResultadoAgente resultado) {}

    private final AgenteReposicion agente;
    private final ClienteOllama ollama;

    public AgenteController(AgenteReposicion agente, ClienteOllama ollama) {
        this.agente = agente;
        this.ollama = ollama;
    }

    /** Para la pantalla: ¿está Ollama listo? ¿Qué hizo el agente la última vez? */
    @GetMapping("/estado")
    public EstadoAgente estado() {
        return new EstadoAgente(agente.iaActivada(), ollama.estado(), agente.ultimaEjecucion());
    }

    /** Botón "Revisar ahora". Puede tardar si el LLM corre en CPU. */
    @PostMapping("/ejecutar")
    public RespuestaEjecucion ejecutar() {
        ResultadoAgente r = agente.ejecutar("Revisión manual");
        return new RespuestaEjecucion(r.resumen(), r);
    }
}
