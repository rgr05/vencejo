package com.vencejo.pedido;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.vencejo.pedido.PedidoDtos.EditarLineasRequest;
import com.vencejo.pedido.PedidoDtos.PedidoResponse;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/pedidos")
public class PedidoController {

    private final PedidoService service;

    public PedidoController(PedidoService service) {
        this.service = service;
    }

    /** GET /api/pedidos?estado=BORRADOR */
    @GetMapping
    public List<PedidoResponse> listar(@RequestParam(required = false) EstadoPedido estado) {
        return service.listar(estado);
    }

    @GetMapping("/{id}")
    public PedidoResponse obtener(@PathVariable Long id) {
        return service.obtener(id);
    }

    @PutMapping("/{id}/lineas")
    public PedidoResponse editarLineas(@PathVariable Long id, @Valid @RequestBody EditarLineasRequest req) {
        return service.editarLineas(id, req.cambios());
    }

    @PostMapping("/{id}/aprobar")
    public PedidoResponse aprobar(@PathVariable Long id) {
        return service.aprobar(id);
    }

    /** La mercancía de un pedido del portal ha llegado a la tienda: se da entrada al stock. */
    @PostMapping("/{id}/recibir")
    public PedidoResponse recibir(@PathVariable Long id) {
        return service.recibirEnTienda(id);
    }

    @PostMapping("/{id}/rechazar")
    public PedidoResponse rechazar(@PathVariable Long id) {
        return service.rechazar(id);
    }
}
