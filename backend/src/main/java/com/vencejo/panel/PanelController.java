package com.vencejo.panel;

import java.util.List;

import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.vencejo.movimiento.MovimientoController.MovimientoResponse;
import com.vencejo.movimiento.MovimientoRepository;
import com.vencejo.producto.EstadoStock;
import com.vencejo.producto.Producto;
import com.vencejo.producto.ProductoRepository;

@RestController
@RequestMapping("/api")
public class PanelController {

    public record Panel(int totalProductos, int enStockBajo, int agotados, int pedidosPendientes,
                        List<AvisoStock> avisos, List<MovimientoResponse> ultimosMovimientos) {}

    private final ProductoRepository productoRepository;
    private final MovimientoRepository movimientoRepository;
    private final AvisoRepository avisoRepository;

    public PanelController(ProductoRepository productoRepository, MovimientoRepository movimientoRepository,
                           AvisoRepository avisoRepository) {
        this.productoRepository = productoRepository;
        this.movimientoRepository = movimientoRepository;
        this.avisoRepository = avisoRepository;
    }

    /** Todo lo que necesita la pantalla de inicio en una sola llamada. */
    @GetMapping("/panel")
    @Transactional(readOnly = true)
    public Panel panel() {
        List<Producto> productos = productoRepository.findAll();
        int agotados = (int) productos.stream().filter(p -> p.getEstado() == EstadoStock.AGOTADO).count();
        int bajos = (int) productos.stream().filter(p -> p.getEstado() == EstadoStock.BAJO).count();
        List<MovimientoResponse> ultimos = movimientoRepository.recientes(PageRequest.of(0, 8)).stream()
                .map(MovimientoResponse::de)
                .toList();
        return new Panel(productos.size(), bajos + agotados, agotados,
                avisoRepository.pedidosPendientesDeAprobar(), avisoRepository.stockBajo(), ultimos);
    }

    /** Los avisos de stock bajo (lo que leerá el agente en el paso 3). */
    @GetMapping("/avisos")
    public List<AvisoStock> avisos() {
        return avisoRepository.stockBajo();
    }
}
