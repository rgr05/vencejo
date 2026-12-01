package com.vencejo.portal;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.vencejo.portal.PortalDtos.ConfirmarRequest;
import com.vencejo.portal.PortalDtos.PedidoPortal;
import com.vencejo.portal.PortalDtos.PortalResponse;
import com.vencejo.portal.PortalDtos.RechazarRequest;

import jakarta.validation.Valid;

/**
 * API del portal de distribuidoras. No usa la contraseña de la demo: la "llave" es el enlace secreto,
 * que llega en la cabecera X-Portal-Token (ver EnlacePortal y ProteccionDemoFilter).
 */
@RestController
@RequestMapping("/api/portal")
public class PortalController {

    static final String CABECERA = "X-Portal-Token";

    private final PortalService service;

    public PortalController(PortalService service) {
        this.service = service;
    }

    @GetMapping
    public PortalResponse portada(@RequestHeader(name = CABECERA, required = false) String secreto) {
        return service.portada(secreto);
    }

    @PostMapping("/pedidos/{id}/confirmar")
    public PedidoPortal confirmar(@RequestHeader(name = CABECERA, required = false) String secreto,
                                  @PathVariable Long id, @Valid @RequestBody ConfirmarRequest req) {
        return service.confirmar(secreto, id, req);
    }

    @PostMapping("/pedidos/{id}/rechazar")
    public PedidoPortal rechazar(@RequestHeader(name = CABECERA, required = false) String secreto,
                                 @PathVariable Long id, @Valid @RequestBody RechazarRequest req) {
        return service.rechazar(secreto, id, req.motivo());
    }

    @PostMapping("/pedidos/{id}/enviado")
    public PedidoPortal enviado(@RequestHeader(name = CABECERA, required = false) String secreto,
                                @PathVariable Long id) {
        return service.marcarEnviado(secreto, id);
    }
}
