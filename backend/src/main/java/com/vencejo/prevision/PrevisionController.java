package com.vencejo.prevision;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.vencejo.prevision.PrevisionService.PrevisionProducto;
import com.vencejo.prevision.PrevisionService.ResultadoAplicar;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/prevision")
public class PrevisionController {

    /** Qué sugerencias aceptar. Como mucho tantas como productos admite la demo. */
    public record AplicarRequest(@NotEmpty @Size(max = 1000) List<@NotNull Long> productoIds) {}

    private final PrevisionService service;

    public PrevisionController(PrevisionService service) {
        this.service = service;
    }

    /** GET /api/prevision: previsión y sugerencia de mínimo/objetivo de cada producto. */
    @GetMapping
    public List<PrevisionProducto> listar() {
        return service.previsiones();
    }

    /** POST /api/prevision/aplicar {"productoIds":[1,2]}: acepta las sugerencias de esos productos. */
    @PostMapping("/aplicar")
    public ResultadoAplicar aplicar(@Valid @RequestBody AplicarRequest req) {
        return service.aplicar(req.productoIds());
    }
}
