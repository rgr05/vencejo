package com.vencejo.agente;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.BufferingClientHttpRequestFactory;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Habla con Ollama, que corre en tu ordenador (por defecto en http://localhost:11434).
 *
 * Usamos su API HTTP directamente con RestClient de Spring, sin librerías extra: así se ve exactamente
 * qué se envía y qué se recibe. Documentación: https://github.com/ollama/ollama/blob/main/docs/api.md
 *
 * Si Ollama no está arrancado o tarda demasiado, los métodos devuelven Optional.empty() en vez de fallar:
 * el agente seguirá funcionando con sus reglas.
 */
@Component
public class ClienteOllama {

    private static final Logger log = LoggerFactory.getLogger(ClienteOllama.class);

    // --- Lo que enviamos y recibimos (forma del JSON de la API de Ollama) ---
    record Mensaje(String role, String content) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record PeticionChat(String model, List<Mensaje> messages, boolean stream, String format, Map<String, Object> options) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record RespuestaChat(Mensaje message) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Modelo(String name) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ListaModelos(List<Modelo> models) {}

    /** Para la pantalla: ¿responde Ollama? ¿Tiene descargado el modelo que usamos? */
    public record EstadoOllama(String url, String modelo, boolean responde, boolean modeloDescargado) {
        public boolean listo() {
            return responde && modeloDescargado;
        }
    }

    private final String url;
    private final String modelo;
    private final RestClient rapido;  // para comprobar si está vivo (2 s)
    private final RestClient lento;   // para generar texto (un modelo en CPU puede tardar)

    public ClienteOllama(@Value("${vencejo.agente.ollama.url:http://localhost:11434}") String url,
                         @Value("${vencejo.agente.ollama.modelo:qwen2.5:3b}") String modelo,
                         @Value("${vencejo.agente.ollama.timeout-segundos:120}") int timeoutSegundos) {
        this.url = url;
        this.modelo = modelo;
        this.rapido = cliente(url, Duration.ofSeconds(2));
        this.lento = cliente(url, Duration.ofSeconds(timeoutSegundos));
    }

    private static RestClient cliente(String url, Duration timeout) {
        HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
        JdkClientHttpRequestFactory fabrica = new JdkClientHttpRequestFactory(http);
        fabrica.setReadTimeout(timeout);
        // Buffering: prepara el cuerpo entero antes de enviarlo, para mandar la cabecera Content-Length
        return RestClient.builder().baseUrl(url).requestFactory(new BufferingClientHttpRequestFactory(fabrica)).build();
    }

    public String modelo() {
        return modelo;
    }

    public EstadoOllama estado() {
        try {
            ListaModelos lista = rapido.get().uri("/api/tags").retrieve().body(ListaModelos.class);
            boolean descargado = lista != null && lista.models() != null && lista.models().stream()
                    .anyMatch(m -> m.name().equals(modelo) || m.name().equals(modelo + ":latest"));
            return new EstadoOllama(url, modelo, true, descargado);
        } catch (RestClientException e) {
            return new EstadoOllama(url, modelo, false, false);
        }
    }

    /**
     * Una conversación de una sola pregunta.
     *
     * @param sistema   instrucciones fijas (el "papel" que hace el modelo)
     * @param usuario   la pregunta con los datos
     * @param soloJson  true para obligar al modelo a responder JSON válido
     */
    public Optional<String> preguntar(String sistema, String usuario, boolean soloJson) {
        var peticion = new PeticionChat(modelo,
                List.of(new Mensaje("system", sistema), new Mensaje("user", usuario)),
                false,
                soloJson ? "json" : null,
                Map.of("temperature", 0.2)); // poca "creatividad": queremos respuestas estables
        try {
            long inicio = System.currentTimeMillis();
            RespuestaChat respuesta = lento.post().uri("/api/chat").body(peticion).retrieve().body(RespuestaChat.class);
            log.info("Ollama ({}) ha respondido en {} ms", modelo, System.currentTimeMillis() - inicio);
            return Optional.ofNullable(respuesta)
                    .map(RespuestaChat::message)
                    .map(Mensaje::content)
                    .map(String::strip)
                    .filter(texto -> !texto.isEmpty());
        } catch (RestClientException e) {
            log.warn("Ollama no ha respondido ({}): el agente sigue con sus reglas", e.getMessage());
            return Optional.empty();
        }
    }
}
