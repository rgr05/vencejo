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
                        || p.getSku().toLowerCase(Locale.ROOT).contains(filtro)
                        || (p.getCodigoBarras() != null
                            && p.getCodigoBarras().toLowerCase(Locale.ROOT).contains(filtro)))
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
        String codigo = CodigoBarras.normalizarOpcional(req.codigoBarras());
        comprobarCodigoLibre(codigo, null);
        Producto nuevo = new Producto(sku, req.nombre().trim(), req.categoria(), req.unidad(),
                req.stockMinimo(), req.stockObjetivo(), req.distribuidoraPreferidaId());
        nuevo.asignarCodigoBarras(codigo);
        Producto producto = repository.save(nuevo);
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

    /** Lo que pasa al escanear: devuelve el producto que lleva ese código o un 404 claro. */
    @Transactional(readOnly = true)
    public Producto buscarPorCodigo(String codigoLeido) {
        String codigo = CodigoBarras.normalizar(codigoLeido);
        return repository.findByCodigoBarras(codigo)
                .orElseThrow(() -> new NoEncontradoException("Ningún producto tiene el código " + codigo));
    }

    /** Asigna (o quita, con null/vacío) el código de barras de un producto. */
    @Transactional
    public Producto asignarCodigo(Long id, String codigoLeido) {
        Producto producto = obtener(id);
        String codigo = CodigoBarras.normalizarOpcional(codigoLeido);
        comprobarCodigoLibre(codigo, id);
        producto.asignarCodigoBarras(codigo);
        return producto;
    }

    /**
     * Un mismo código no puede estar en dos productos (si no, al escanear no sabríamos cuál es).
     * La base de datos también lo impide con un índice único, por si dos peticiones llegan a la vez.
     */
    private void comprobarCodigoLibre(String codigo, Long idPropio) {
        if (codigo == null) {
            return;
        }
        repository.findByCodigoBarras(codigo)
                .filter(otro -> !otro.getId().equals(idPropio))
                .ifPresent(otro -> {
                    throw new ReglaNegocioException("El código " + codigo + " ya es de «" + otro.getNombre() + "»");
                });
    }
}
