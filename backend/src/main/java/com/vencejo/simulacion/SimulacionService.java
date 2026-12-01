package com.vencejo.simulacion;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vencejo.movimiento.StockService;
import com.vencejo.movimiento.TipoMovimiento;
import com.vencejo.panel.AvisoRepository;
import com.vencejo.panel.AvisoStock;
import com.vencejo.producto.Producto;
import com.vencejo.producto.ProductoRepository;

/**
 * Solo para la demo: genera ventas aleatorias para que se vean saltar los avisos
 * sin esperar a que pase el tiempo real.
 */
@Service
public class SimulacionService {

    public record Venta(String sku, String nombre, int cantidad) {}

    public record ResultadoSimulacion(List<Venta> ventas, List<AvisoStock> nuevosAvisos) {}

    private final ProductoRepository productoRepository;
    private final StockService stockService;
    private final AvisoRepository avisoRepository;
    private final Random random = new Random();

    public SimulacionService(ProductoRepository productoRepository, StockService stockService,
                             AvisoRepository avisoRepository) {
        this.productoRepository = productoRepository;
        this.stockService = stockService;
        this.avisoRepository = avisoRepository;
    }

    @Transactional
    public ResultadoSimulacion simularDiaDeVentas() {
        Set<Long> conAvisoAntes = avisoRepository.stockBajo().stream()
                .map(AvisoStock::id)
                .collect(Collectors.toSet());

        List<Producto> conStock = new ArrayList<>(productoRepository.findAll().stream()
                .filter(p -> p.getStockActual() > 0)
                .toList());
        Collections.shuffle(conStock, random);

        int numeroDeVentas = Math.min(conStock.size(), 6 + random.nextInt(5)); // entre 6 y 10 productos
        List<Venta> ventas = new ArrayList<>();
        for (Producto p : conStock.subList(0, numeroDeVentas)) {
            int maximo = Math.max(1, Math.min(p.getStockActual(), Math.max(2, p.getStockObjetivo() / 3)));
            int cantidad = 1 + random.nextInt(maximo);
            stockService.registrar(p.getId(), TipoMovimiento.SALIDA, cantidad, "Venta (simulada)");
            ventas.add(new Venta(p.getSku(), p.getNombre(), cantidad));
        }

        // Los cambios de JPA se guardan al final de la transacción; forzamos que se escriban ya
        // para que la consulta SQL de avisos vea el stock actualizado.
        productoRepository.flush();
        List<AvisoStock> nuevos = avisoRepository.stockBajo().stream()
                .filter(a -> !conAvisoAntes.contains(a.id()))
                .toList();
        return new ResultadoSimulacion(ventas, nuevos);
    }
}
