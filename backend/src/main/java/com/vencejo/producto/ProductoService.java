package com.vencejo.producto;

import java.util.List;
import java.util.Locale;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vencejo.comun.NoEncontradoException;
import com.vencejo.comun.ReglaNegocioException;
import com.vencejo.movimiento.StockService;
import com.vencejo.movimiento.TipoMovimiento;
import com.vencejo.producto.ProductoDtos.CrearProductoRequest;
import com.vencejo.producto.ProductoDtos.EditarProductoRequest;

@Service
public class ProductoService {

    private final ProductoRepository repository;
    private final StockService stockService;
    private final long maxProductos;

    public ProductoService(ProductoRepository repository, StockService stockService,
                           @Value("${vencejo.demo.max-productos:1000}") long maxProductos) {
        this.repository = repository;
        this.stockService = stockService;
        this.maxProductos = maxProductos;
    }

    @Transactional(readOnly = true)
    public List<Producto> buscar(String texto, EstadoStock estado) {
        String filtro = texto == null ? "" : texto.trim().toLowerCase(Locale.ROOT);
        return repository.findAllByOrderByCategoriaAscNombreAsc().stream()
                .filter(p -> estado == null || p.getEstado() == estado)
                .filter(p -> filtro.isEmpty()
                        || p.getNombre().toLowerCase(Locale.ROOT).contains(filtro)
                        || p.getSku().toLowerCase(Locale.ROOT).contains(filtro))
                .toList();
    }

    @Transactional(readOnly = true)
    public Producto obtener(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new NoEncontradoException("No existe el producto " + id));
    }

    @Transactional
    public Producto crear(CrearProductoRequest req) {
        if (repository.count() >= maxProductos) {
            throw new ReglaNegocioException("La demo admite como máximo " + maxProductos + " productos");
        }
        String sku = req.sku().trim().toUpperCase(Locale.ROOT);
        if (repository.existsBySku(sku)) {
            throw new ReglaNegocioException("Ya existe un producto con el SKU " + sku);
        }
        Producto producto = repository.save(new Producto(sku, req.nombre().trim(), req.categoria(), req.unidad(),
                req.stockMinimo(), req.stockObjetivo(), req.distribuidoraPreferidaId()));
        if (req.stockInicial() > 0) {
            stockService.registrar(producto.getId(), TipoMovimiento.ENTRADA, req.stockInicial(), "Alta de producto");
        }
        return producto;
    }

    @Transactional
    public Producto editar(Long id, EditarProductoRequest req) {
        Producto producto = obtener(id);
        producto.actualizarDatos(req.nombre().trim(), req.categoria(), req.unidad(),
                req.stockMinimo(), req.stockObjetivo(), req.distribuidoraPreferidaId());
        return producto; // JPA guarda los cambios al terminar la transacción
    }
}
