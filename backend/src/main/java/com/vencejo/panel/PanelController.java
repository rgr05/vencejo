package com.vencejo.panel;

import java.util.List;

import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.vencejo.movimiento.MovimientoController.MovimientoResponse;
import com.vencejo.movimiento.MovimientoRepository;
import com.vencejo.prevision.PrevisionService;

@RestController
@RequestMapping("/api")
public class PanelController {

    /** Días de actividad que manda el panel (el gráfico enseña la última semana o las 4 últimas). */
    static final int DIAS_ACTIVIDAD = 28;

    /**
     * sugerenciasTemporada: productos cuyo mínimo u objetivo conviene cambiar según la previsión.
     * actividad: salidas y entradas por día de los últimos {@link #DIAS_ACTIVIDAD} días, el más antiguo primero.
     */
    public record Panel(int totalProductos, int enStockBajo, int agotados, int pedidosPendientes, int pedidosEnCamino,
                        int sugerenciasTemporada, List<AvisoStock> avisos, List<MovimientoResponse> ultimosMovimientos,
                        List<ActividadDia> actividad) {}

    private final MovimientoRepository movimientoRepository;
    private final AvisoRepository avisoRepository;
    private final PrevisionService previsionService;

    public PanelController(MovimientoRepository movimientoRepository, AvisoRepository avisoRepository,
                           PrevisionService previsionService) {
        this.movimientoRepository = movimientoRepository;
        this.avisoRepository = avisoRepository;
        this.previsionService = previsionService;
    }

    /** Todo lo que necesita la pantalla de inicio en una sola llamada. */
    @GetMapping("/panel")
    @Transactional(readOnly = true)
    public Panel panel() {
        AvisoRepository.Recuento recuento = avisoRepository.contarProductos();
        List<MovimientoResponse> ultimos = movimientoRepository.recientes(PageRequest.of(0, 8)).stream()
                .map(MovimientoResponse::de)
                .toList();
        return new Panel(recuento.total(), recuento.bajos(), recuento.agotados(),
                avisoRepository.pedidosPendientesDeAprobar(), avisoRepository.pedidosEnCamino(),
                previsionService.sugerenciasPendientes(), avisoRepository.stockBajo(), ultimos,
                avisoRepository.actividad(DIAS_ACTIVIDAD));
    }

    /** Los avisos de stock bajo (lo que leerá el agente en el paso 3). */
    @GetMapping("/avisos")
    public List<AvisoStock> avisos() {
        return avisoRepository.stockBajo();
    }
}
