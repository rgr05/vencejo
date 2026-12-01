package com.vencejo.movimiento;

import static com.vencejo.producto.ProductoDtos.MAX_STOCK;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/movimientos")
public class MovimientoController {

    public record MovimientoRequest(@NotNull Long productoId, @NotNull TipoMovimiento tipo,
                                    @Min(-MAX_STOCK) @Max(MAX_STOCK) int cantidad,
                                    @Size(max = 160) String motivo) {}

    public record MovimientoResponse(Long id, Long productoId, String productoNombre, String sku,
                                     TipoMovimiento tipo, int cantidad, String motivo, LocalDateTime creadoEn) {

        public static MovimientoResponse de(Movimiento m) {
            return new MovimientoResponse(m.getId(), m.getProducto().getId(), m.getProducto().getNombre(),
                    m.getProducto().getSku(), m.getTipo(), m.getCantidad(), m.getMotivo(), m.getCreadoEn());
        }
    }

    private final StockService stockService;
    private final MovimientoRepository repository;

    public MovimientoController(StockService stockService, MovimientoRepository repository) {
        this.stockService = stockService;
        this.repository = repository;
    }

    /** GET /api/movimientos?productoId=3&limite=50 */
    @GetMapping
    public List<MovimientoResponse> listar(@RequestParam(required = false) Long productoId,
                                           @RequestParam(defaultValue = "100") int limite) {
        PageRequest pagina = PageRequest.of(0, Math.min(Math.max(limite, 1), 500));
        List<Movimiento> movimientos = productoId == null
                ? repository.recientes(pagina)
                : repository.recientesDeProducto(productoId, pagina);
        return movimientos.stream().map(MovimientoResponse::de).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public MovimientoResponse registrar(@Valid @RequestBody MovimientoRequest req) {
        Movimiento m = stockService.registrar(req.productoId(), req.tipo(), req.cantidad(), req.motivo());
        return MovimientoResponse.de(m);
    }
}
