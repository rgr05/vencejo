package com.vencejo.agente;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Consumer;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import com.vencejo.distribuidora.CatalogoRepository;
import com.vencejo.distribuidora.Distribuidora;
import com.vencejo.distribuidora.DistribuidoraRepository;
import com.vencejo.distribuidora.OfertaCatalogo;
import com.vencejo.panel.AvisoRepository;
import com.vencejo.panel.AvisoStock;
import com.vencejo.pedido.Pedido;
import com.vencejo.pedido.PedidoRepository;
import com.vencejo.prevision.PrevisionService;
import com.vencejo.producto.Producto;
import com.vencejo.producto.ProductoRepository;

/** Si el pedido de una distribuidora no se puede guardar, el agente sigue con las demás. */
class AgenteReposicionFallosTest {

    @Test
    @SuppressWarnings("unchecked")
    void unPedidoImposibleNoBloqueaALasDemasDistribuidoras() {
        AvisoRepository avisos = mock(AvisoRepository.class);
        PedidoRepository pedidos = mock(PedidoRepository.class);
        CatalogoRepository catalogo = mock(CatalogoRepository.class);
        DistribuidoraRepository distribuidoras = mock(DistribuidoraRepository.class);
        ProductoRepository productos = mock(ProductoRepository.class);
        TransactionTemplate transaccion = mock(TransactionTemplate.class);

        // Va primero (agotado) y su pedido saldría por 1.000.000 × 150 €; el segundo es normal
        AvisoStock enorme = new AvisoStock(1L, "A", "Producto con objetivo absurdo", "X", "ud", 0, 10, 1_000_000, 1_000_000, null);
        AvisoStock normal = new AvisoStock(2L, "B", "Tornillos", "X", "ud", 1, 5, 15, 14, null);
        when(avisos.stockBajo()).thenReturn(List.of(enorme, normal));
        when(pedidos.productosEnPedidosAbiertos()).thenReturn(Set.of());
        when(pedidos.productosRechazadosDesde(any())).thenReturn(Set.of());
        when(catalogo.ofertasPara(anyList())).thenReturn(Map.of(
                1L, List.of(new OfertaCatalogo(1L, 10L, "Cara", new BigDecimal("150"), 1, 2, BigDecimal.ZERO)),
                2L, List.of(new OfertaCatalogo(2L, 20L, "Normal", new BigDecimal("4.20"), 1, 2, BigDecimal.ZERO))));
        when(pedidos.findByDistribuidoraIdAndEstadoAndOrigen(any(), any(), any())).thenReturn(Optional.empty());
        when(distribuidoras.getReferenceById(any())).thenReturn(mock(Distribuidora.class));
        when(productos.getReferenceById(any())).thenAnswer(inv -> {
            Producto p = new Producto("SKU", "Producto", "X", "ud", 5, 15, null);
            ReflectionTestUtils.setField(p, "id", inv.getArgument(0));
            return p;
        });
        when(pedidos.save(any(Pedido.class))).thenAnswer(inv -> {
            Pedido p = inv.getArgument(0);
            ReflectionTestUtils.setField(p, "id", 99L);
            return p;
        });
        doAnswer(inv -> {
            ((Consumer<TransactionStatus>) inv.getArgument(0)).accept(null);
            return null;
        }).when(transaccion).executeWithoutResult(any());

        AgenteReposicion agente = new AgenteReposicion(avisos, pedidos, catalogo, distribuidoras, productos,
                mock(AsistenteIA.class), mock(ClienteOllama.class), transaccion, "reglas", 24,
                mock(PrevisionService.class), false, 90);

        ResultadoAgente r = agente.ejecutar("prueba");

        assertThat(r.pedidosNuevos()).containsExactly(99L);          // el de «Normal» sí se ha guardado
        assertThat(r.lineasPropuestas()).isEqualTo(1);
        assertThat(r.avisoModo()).contains("No he podido preparar el pedido para Cara");
        assertThat(agente.ultimaEjecucion()).isSameAs(r);             // y queda registrada la ejecución
    }

    @Test
    @SuppressWarnings("unchecked")
    void conOllamaLentoSeAcabaElPresupuestoYSigueSoloConReglas() {
        AvisoRepository avisos = mock(AvisoRepository.class);
        PedidoRepository pedidos = mock(PedidoRepository.class);
        CatalogoRepository catalogo = mock(CatalogoRepository.class);
        TransactionTemplate transaccion = mock(TransactionTemplate.class);
        ClienteOllama ollama = mock(ClienteOllama.class);
        AsistenteIA ia = mock(AsistenteIA.class);
        when(ollama.estado()).thenReturn(new ClienteOllama.EstadoOllama("http://x", "m", true, true));
        when(avisos.stockBajo()).thenReturn(List.of(new AvisoStock(2L, "B", "Tornillos", "X", "ud", 1, 5, 15, 14, null)));
        when(pedidos.productosEnPedidosAbiertos()).thenReturn(Set.of());
        when(pedidos.productosRechazadosDesde(any())).thenReturn(Set.of());
        when(catalogo.ofertasPara(anyList())).thenReturn(Map.of(2L, List.of(
                new OfertaCatalogo(2L, 20L, "Una", new BigDecimal("4.20"), 1, 2, BigDecimal.ZERO),
                new OfertaCatalogo(2L, 30L, "Otra", new BigDecimal("4.30"), 1, 2, BigDecimal.ZERO))));
        doAnswer(inv -> null).when(transaccion).executeWithoutResult(any(Consumer.class));

        // Presupuesto 0: no da tiempo a ninguna pregunta al LLM
        AgenteReposicion agente = new AgenteReposicion(avisos, pedidos, catalogo, mock(DistribuidoraRepository.class),
                mock(ProductoRepository.class), ia, ollama, transaccion, "ollama", 24, mock(PrevisionService.class), false, 0);

        ResultadoAgente r = agente.ejecutar("prueba");

        verify(ia, never()).elegirDistribuidora(any(), anyList());
        verify(ia, never()).redactarExplicacion(anyList());
        assertThat(r.avisoModo()).contains("muy lento");
        assertThat(r.modo()).isEqualTo("Solo reglas");
    }
}
