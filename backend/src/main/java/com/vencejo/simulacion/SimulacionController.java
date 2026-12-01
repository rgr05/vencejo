package com.vencejo.simulacion;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.vencejo.simulacion.SimulacionService.ResultadoSimulacion;

@RestController
@RequestMapping("/api/simulacion")
public class SimulacionController {

    private final SimulacionService service;

    public SimulacionController(SimulacionService service) {
        this.service = service;
    }

    @PostMapping("/dia-de-ventas")
    public ResultadoSimulacion diaDeVentas() {
        return service.simularDiaDeVentas();
    }
}
