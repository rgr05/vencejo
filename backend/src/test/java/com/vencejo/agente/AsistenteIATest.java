package com.vencejo.agente;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.vencejo.agente.PlanificadorReposicion.Eleccion;
import com.vencejo.distribuidora.OfertaCatalogo;
import com.vencejo.panel.AvisoStock;

/** Comprueba que no nos creemos cualquier cosa que diga el LLM. */
class AsistenteIATest {

    private final ClienteOllama ollama = mock(ClienteOllama.class);
    private final AsistenteIA asistente = new AsistenteIA(ollama, new ObjectMapper());

    private final OfertaCatalogo norte = PlanificadorReposicionTest.oferta(1L, "Suministros Industriales Norte", "3.80", 12, 1);
    private final OfertaCatalogo sur = PlanificadorReposicionTest.oferta(3L, "Electro-Fontanería Sur", "3.60", 12, 3);
    private final AvisoStock pilas = new AvisoStock(28L, "PIL-AA", "Pilas alcalinas AA (pack 4)", "Electricidad", "pack",
            0, 6, 24, 24, null);

    @Test
    void aceptaUnaEleccionValida() {
        when(ollama.modelo()).thenReturn("qwen2.5:3b");

        Optional<Eleccion> e = asistente.interpretarEleccion(
                "{\"distribuidoraId\": 1, \"motivo\": \"Está agotado y Norte entrega en 1 día.\"}", List.of(norte, sur));

        assertThat(e).isPresent();
        assertThat(e.get().oferta()).isEqualTo(norte);
        assertThat(e.get().motivo()).isEqualTo("Está agotado y Norte entrega en 1 día");
        assertThat(e.get().decididaPor()).isEqualTo("Ollama (qwen2.5:3b)");
    }

    @Test
    void descartaUnaDistribuidoraInventada() {
        assertThat(asistente.interpretarEleccion("{\"distribuidoraId\": 7, \"motivo\": \"la mejor\"}", List.of(norte, sur)))
                .isEmpty();
    }

    @Test
    void descartaRespuestasQueNoSonJson() {
        assertThat(asistente.interpretarEleccion("Te recomiendo la primera", List.of(norte, sur))).isEmpty();
    }

    @Test
    void laExplicacionDebeMencionarLasCantidadesReales() {
        LineaPropuesta linea = new LineaPropuesta(pilas, norte, 24, "motivo", "Reglas");

        assertThat(AsistenteIA.validarExplicacion("Pido 24 packs de pilas porque están agotadas.", List.of(linea))).isPresent();
        // El modelo se ha inventado la cantidad: fuera
        assertThat(AsistenteIA.validarExplicacion("Pido 20 packs de pilas.", List.of(linea))).isEmpty();
        // "240" no cuenta como "24"
        assertThat(AsistenteIA.validarExplicacion("Pido 240 packs de pilas.", List.of(linea))).isEmpty();
    }

    @Test
    void sinOllamaNoHayEleccion() {
        when(ollama.preguntar(org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyBoolean())).thenReturn(Optional.empty());

        assertThat(asistente.elegirDistribuidora(pilas, List.of(norte, sur))).isEmpty();
    }
}
