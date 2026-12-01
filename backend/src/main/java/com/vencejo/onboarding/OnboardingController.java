package com.vencejo.onboarding;

import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.vencejo.onboarding.OnboardingDtos.CatalogoRequest;
import com.vencejo.onboarding.OnboardingDtos.DatosTienda;
import com.vencejo.onboarding.OnboardingDtos.EmpezarRequest;
import com.vencejo.onboarding.OnboardingDtos.NuevaDistribuidora;
import com.vencejo.onboarding.OnboardingDtos.ResultadoImportacion;
import com.vencejo.onboarding.OnboardingDtos.Tienda;
import com.vencejo.onboarding.OnboardingDtos.UmbralesRequest;

import jakarta.validation.Valid;

/**
 * API del asistente de bienvenida (pantalla /bienvenida).
 * El orden de los métodos sigue el orden de los pasos del asistente.
 */
@RestController
@RequestMapping("/api")
public class OnboardingController {

    private final OnboardingService service;

    public OnboardingController(OnboardingService service) {
        this.service = service;
    }

    /** Datos de la tienda y cuánto lleva configurado. Lo usa toda la app (cabecera, panel...). */
    @GetMapping("/tienda")
    public Tienda tienda() {
        return service.tienda();
    }

    @PutMapping("/tienda")
    public Tienda guardarTienda(@Valid @RequestBody DatosTienda datos) {
        return service.guardarDatos(datos);
    }

    /** Paso 1. Borra los datos y empieza con la tienda vacía, o recarga la ferretería de ejemplo. */
    @PostMapping("/onboarding/empezar")
    public Tienda empezar(@Valid @RequestBody EmpezarRequest req) {
        if (!req.ejemplo() && req.datos() == null) {
            throw new IllegalArgumentException("Faltan los datos de la tienda");
        }
        return service.empezar(req.ejemplo(), req.datos());
    }

    /**
     * Paso 2. El cuerpo es el texto del CSV tal cual (o lo pegado desde Excel).
     * Sin {@code confirmar=true} solo devuelve la vista previa con los errores de cada fila.
     */
    @PostMapping(value = "/onboarding/importar", consumes = "text/plain")
    public ResultadoImportacion importar(@RequestBody String csv,
                                         @RequestParam(defaultValue = "false") boolean confirmar) {
        return service.importar(csv, confirmar);
    }

    /** Paso 3. Mínimos y objetivos de muchos productos a la vez. */
    @PutMapping("/onboarding/umbrales")
    public Map<String, Integer> umbrales(@Valid @RequestBody UmbralesRequest req) {
        return Map.of("actualizados", service.guardarUmbrales(req.umbrales()));
    }

    /** Paso 4. Alta de una distribuidora. */
    @PostMapping("/distribuidoras")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Long> crearDistribuidora(@Valid @RequestBody NuevaDistribuidora req) {
        return Map.of("id", service.crearDistribuidora(req));
    }

    /** Paso 4. Quién vende cada producto, a qué precio y en qué lotes. */
    @PutMapping("/onboarding/catalogo")
    public Map<String, Integer> catalogo(@Valid @RequestBody CatalogoRequest req) {
        return Map.of("guardados", service.asignarCatalogo(req.asignaciones()));
    }

    /** Paso 5, al terminar. */
    @PostMapping("/onboarding/completar")
    public Tienda completar() {
        return service.completar();
    }
}
