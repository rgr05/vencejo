package com.vencejo.distribuidora;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/distribuidoras")
public class DistribuidoraController {

    public record DistribuidoraResponse(Long id, String nombre, String email, String telefono,
                                        BigDecimal pedidoMinimo, int diasEntrega, int productosEnCatalogo) {}

    private final DistribuidoraRepository repository;
    private final JdbcClient jdbc;

    public DistribuidoraController(DistribuidoraRepository repository, JdbcClient jdbc) {
        this.repository = repository;
        this.jdbc = jdbc;
    }

    @GetMapping
    public List<DistribuidoraResponse> listar() {
        Map<Long, Integer> productos = contarCatalogos();
        return repository.findAll(Sort.by("nombre")).stream()
                .map(d -> new DistribuidoraResponse(d.getId(), d.getNombre(), d.getEmail(), d.getTelefono(),
                        d.getPedidoMinimo(), d.getDiasEntrega(), productos.getOrDefault(d.getId(), 0)))
                .toList();
    }

    /**
     * Cuántos productos tiene cada distribuidora, en UNA consulta con GROUP BY.
     * Antes se hacía una consulta por distribuidora (el problema "N+1": 1 lista + N recuentos).
     */
    private Map<Long, Integer> contarCatalogos() {
        return jdbc.sql("SELECT distribuidora_id, count(*) AS n FROM catalogo_distribuidora GROUP BY distribuidora_id")
                .query((fila, i) -> Map.entry(fila.getLong("distribuidora_id"), fila.getInt("n")))
                .list()
                .stream()
                .collect(java.util.stream.Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }
}
