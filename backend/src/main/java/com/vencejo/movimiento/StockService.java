package com.vencejo.movimiento;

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

    public StockService(ProductoRepository productoRepository, MovimientoRepository movimientoRepository) {
        this.productoRepository = productoRepository;
        this.movimientoRepository = movimientoRepository;
    }

    @Transactional
    public Movimiento registrar(Long productoId, TipoMovimiento tipo, int cantidad, String motivo) {
        Producto producto = productoRepository.findByIdParaActualizar(productoId)
                .orElseThrow(() -> new NoEncontradoException("No existe el producto " + productoId));

        int variacion = calcularVariacion(tipo, cantidad);
        int nuevoStock = producto.getStockActual() + variacion;
        if (nuevoStock < 0) {
            throw new ReglaNegocioException("Stock insuficiente de " + producto.getNombre()
                    + ": hay " + producto.getStockActual() + " y se intentan restar " + (-variacion));
        }

        producto.cambiarStock(nuevoStock);
        return movimientoRepository.save(new Movimiento(producto, tipo, cantidad, motivo));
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
