package com.vencejo.producto;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.vencejo.producto.ProductoDtos.CodigoBarrasRequest;
import com.vencejo.producto.ProductoDtos.CrearProductoRequest;
import com.vencejo.producto.ProductoDtos.EditarProductoRequest;
import com.vencejo.producto.ProductoDtos.ProductoResponse;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/productos")
public class ProductoController {

    private final ProductoService service;

    public ProductoController(ProductoService service) {
        this.service = service;
    }

    /** GET /api/productos?q=tornillo&estado=BAJO */
    @GetMapping
    public List<ProductoResponse> listar(@RequestParam(required = false) String q,
                                        @RequestParam(required = false) EstadoStock estado) {
        return service.buscar(q, estado).stream().map(ProductoResponse::de).toList();
    }

    @GetMapping("/{id}")
    public ProductoResponse obtener(@PathVariable Long id) {
        return ProductoResponse.de(service.obtener(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProductoResponse crear(@Valid @RequestBody CrearProductoRequest req) {
        return ProductoResponse.de(service.crear(req));
    }

    @PutMapping("/{id}")
    public ProductoResponse editar(@PathVariable Long id, @Valid @RequestBody EditarProductoRequest req) {
        return ProductoResponse.de(service.editar(id, req));
    }

    /** GET /api/productos/codigo/8412345678905 — lo usa el escáner de la cámara. */
    @GetMapping("/codigo/{codigo}")
    public ProductoResponse porCodigo(@PathVariable String codigo) {
        return ProductoResponse.de(service.buscarPorCodigo(codigo));
    }

    /** PUT /api/productos/7/codigo-barras { "codigoBarras": "8412345678905" } (null o "" lo quita) */
    @PutMapping("/{id}/codigo-barras")
    public ProductoResponse asignarCodigo(@PathVariable Long id, @Valid @RequestBody CodigoBarrasRequest req) {
        return ProductoResponse.de(service.asignarCodigo(id, req.codigoBarras()));
    }
}
