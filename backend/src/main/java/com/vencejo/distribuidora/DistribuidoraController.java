package com.vencejo.distribuidora;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.vencejo.portal.PortalDtos.EnlaceNuevo;
import com.vencejo.portal.PortalService;

@RestController
@RequestMapping("/api/distribuidoras")
public class DistribuidoraController {

    public record DistribuidoraResponse(Long id, String nombre, String email, String telefono,
                                        BigDecimal pedidoMinimo, int diasEntrega, int productosEnCatalogo,
                                        boolean usaPortal, LocalDateTime portalEnlaceCreadoEn) {}

    private final DistribuidoraRepository repository;
    private final JdbcClient jdbc;
    private final PortalService portal;

    public DistribuidoraController(DistribuidoraRepository repository, JdbcClient jdbc, PortalService portal) {
        this.repository = repository;
        this.jdbc = jdbc;
        this.portal = portal;
    }

    @GetMapping
    public List<DistribuidoraResponse> listar() {
        Map<Long, Integer> productos = contarCatalogos();
        return repository.findAll(Sort.by("nombre")).stream()
                .map(d -> new DistribuidoraResponse(d.getId(), d.getNombre(), d.getEmail(), d.getTelefono(),
                        d.getPedidoMinimo(), d.getDiasEntrega(), productos.getOrDefault(d.getId(), 0),
                        d.usaPortal(), d.getPortalEnlaceCreadoEn()))
                .toList();
    }

    /**
     * Activa el portal de una distribuidora (o le cambia el enlace). La respuesta trae el enlace secreto
     * UNA sola vez y no se guarda en ninguna caché (no-store).
     */
    @PostMapping("/{id}/portal")
    public ResponseEntity<EnlaceNuevo> crearEnlacePortal(@PathVariable Long id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(portal.crearEnlace(id));
    }

    /** Quita el acceso al portal: el enlace deja de funcionar y vuelve a responder la distribuidora simulada. */
    @DeleteMapping("/{id}/portal")
    public ResponseEntity<Void> desactivarPortal(@PathVariable Long id) {
        portal.desactivar(id);
        return ResponseEntity.noContent().build();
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
