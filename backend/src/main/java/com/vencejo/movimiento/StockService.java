package com.vencejo.movimiento;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vencejo.comun.NoEncontradoException;
import com.vencejo.comun.ReglaNegocioException;
import com.vencejo.producto.Producto;
import com.vencejo.producto.ProductoRepository;

/**
 * El único sitio donde cambia el stock.
 *
 * Regla de oro: guardar el movimiento y actualizar stock_actual van en la MISMA transacción.
 * Si algo falla a mitad, la base de datos deshace las dos cosas y nunca quedan desalineadas.
 */
@Service
public class StockService {

    private final ProductoRepository productoRepository;
    private final MovimientoRepository movimientoRepository;
    private final ApplicationEventPublisher eventos;

    public StockService(ProductoRepository productoRepository, MovimientoRepository movimientoRepository,
                        ApplicationEventPublisher eventos) {
        this.productoRepository = productoRepository;
        this.movimientoRepository = movimientoRepository;
        this.eventos = eventos;
    }

    /**
     * Se publica cuando un producto que estaba bien pasa a stock bajo.
     * El agente de reposición lo escucha (paso 3) sin que StockService tenga que conocerlo.
     */
    public record ProductoEntroEnStockBajo(Long productoId) {}

    @Transactional
    public Movimiento registrar(Long productoId, TipoMovimiento tipo, int cantidad, String motivo) {
        return registrar(productoId, tipo, cantidad, motivo, null);
    }

    @Transactional
    public Movimiento registrar(Long productoId, TipoMovimiento tipo, int cantidad, String motivo, Long pedidoId) {
        Producto producto = productoRepository.findByIdParaActualizar(productoId)
                .orElseThrow(() -> new NoEncontradoException("No existe el producto " + productoId));

        int variacion = calcularVariacion(tipo, cantidad);
        int nuevoStock;
        try {
            nuevoStock = Math.addExact(producto.getStockActual(), variacion); // falla si el número no cabe en un int
        } catch (ArithmeticException e) {
            throw new ReglaNegocioException("La cantidad es demasiado grande para el stock de " + producto.getNombre());
        }
        if (nuevoStock < 0) {
            throw new ReglaNegocioException("Stock insuficiente de " + producto.getNombre()
                    + ": hay " + producto.getStockActual() + " y se intentan restar " + (-variacion));
        }

        boolean estabaBajo = producto.getStockActual() <= producto.getStockMinimo();
        producto.cambiarStock(nuevoStock);
        if (!estabaBajo && nuevoStock <= producto.getStockMinimo()) {
            eventos.publishEvent(new ProductoEntroEnStockBajo(producto.getId()));
        }
        return movimientoRepository.save(new Movimiento(producto, tipo, cantidad, motivo, pedidoId));
    }

    /** Traduce el tipo de movimiento a cuánto sube (+) o baja (-) el stock. */
    static int calcularVariacion(TipoMovimiento tipo, int cantidad) {
        return switch (tipo) {
            case ENTRADA -> {
                exigirPositiva(cantidad);
                yield cantidad;
            }
            case SALIDA -> {
                exigirPositiva(cantidad);
                yield -cantidad;
            }
            case AJUSTE -> {
                if (cantidad == 0) {
                    throw new IllegalArgumentException("Un ajuste no puede ser de 0 unidades");
                }
                yield cantidad;
            }
        };
    }

    private static void exigirPositiva(int cantidad) {
        if (cantidad <= 0) {
            throw new IllegalArgumentException("La cantidad debe ser mayor que 0");
        }
    }
}
