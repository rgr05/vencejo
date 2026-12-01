package com.vencejo.distribuidora;

import java.math.BigDecimal;
import java.util.List;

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
        return repository.findAll(Sort.by("nombre")).stream()
                .map(d -> new DistribuidoraResponse(d.getId(), d.getNombre(), d.getEmail(), d.getTelefono(),
                        d.getPedidoMinimo(), d.getDiasEntrega(), contarCatalogo(d.getId())))
                .toList();
    }

    private int contarCatalogo(Long distribuidoraId) {
        return jdbc.sql("SELECT count(*) FROM catalogo_distribuidora WHERE distribuidora_id = ?")
                .param(distribuidoraId)
                .query(Integer.class)
                .single();
    }
}
