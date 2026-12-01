package com.vencejo.onboarding;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import com.vencejo.producto.ProductoDtos;

/**
 * Convierte el texto de un CSV (o lo que se pega al copiar columnas de Excel) en filas de productos.
 *
 * Pensado para dueños de tiendas, no para informáticos:
 * - Acepta separador «;» (Excel en español), «,» o tabulador (copiar y pegar desde Excel).
 * - Reconoce cabeceras con o sin tildes y con sinónimos: «código» = «sku», «proveedor» = «distribuidora»...
 * - Solo es obligatorio el nombre. Lo demás tiene valores por defecto razonables.
 * - Precios con coma o punto decimal, y con o sin «€».
 *
 * No toca la base de datos: así se puede probar con tests sencillos. Lo que depende de la base de datos
 * (SKU ya existentes, generar SKU que falten) lo hace {@link OnboardingService}.
 */
public final class LectorCsvProductos {

    public static final int MAX_FILAS = 1000;

    /**
     * Precio ya normalizado («1.234,56 €» → «1234.56»): hasta 8 cifras enteras y 15 decimales, sin exponente.
     * Se comprueba antes de crear el BigDecimal porque «1E+60000000» es un BigDecimal válido que tarda
     * decenas de segundos en redondearse, y «1e-1000000000» lanza ArithmeticException.
     */
    private static final Pattern FORMATO_PRECIO = Pattern.compile("-?(?=\\.?\\d)\\d{0,8}(\\.\\d{0,15})?");
    /** Número sin exponente pero con demasiadas cifras enteras: se avisa de que es demasiado grande. */
    private static final Pattern PRECIO_ENORME = Pattern.compile("\\d{9,}(\\.\\d*)?");

    /** Columnas que entendemos y los nombres con los que pueden venir en la cabecera. */
    enum Columna {
        SKU("sku", "codigo", "cod", "referencia", "ref"),
        NOMBRE("nombre", "producto", "descripcion", "articulo"),
        CATEGORIA("categoria", "familia", "seccion"),
        UNIDAD("unidad", "unidadmedida", "formato"),
        STOCK("stock", "stockactual", "cantidad", "existencias", "unidades"),
        MINIMO("minimo", "stockminimo", "min"),
        OBJETIVO("objetivo", "stockobjetivo", "maximo", "max"),
        DISTRIBUIDORA("distribuidora", "proveedor"),
        PRECIO("precio", "preciocompra", "coste", "costo", "preciounitario"),
        LOTE("lote", "unidadesporlote", "multiplo", "caja");

        final Set<String> alias;

        Columna(String... alias) {
            this.alias = Set.of(alias);
        }
    }

    /** Una fila del archivo ya interpretada. Si {@code errores} no está vacío, no se importa. */
    public record Fila(int linea, String sku, String nombre, String categoria, String unidad,
                       int stock, Integer minimo, Integer objetivo,
                       String distribuidora, BigDecimal precio, int lote, List<String> errores) {

        public boolean valida() {
            return errores.isEmpty();
        }
    }

    public record Resultado(List<Fila> filas, List<String> columnasReconocidas, List<String> columnasIgnoradas) {}

    private LectorCsvProductos() {}

    public static Resultado leer(String texto) {
        if (texto == null || texto.isBlank()) {
            throw new IllegalArgumentException("El archivo está vacío");
        }
        List<String> lineas = texto.replace("\uFEFF", "").lines().toList(); // \uFEFF = marca BOM de Excel
        int primera = 0;
        while (primera < lineas.size() && lineas.get(primera).isBlank()) {
            primera++;
        }
        String cabecera = lineas.get(primera);
        char separador = detectarSeparador(cabecera);

        // ¿Qué columna es cada posición?
        List<String> titulos = partir(cabecera, separador);
        Map<Columna, Integer> posiciones = new HashMap<>();
        List<String> reconocidas = new ArrayList<>();
        List<String> ignoradas = new ArrayList<>();
        for (int i = 0; i < titulos.size(); i++) {
            Columna c = columnaPara(titulos.get(i));
            if (c != null && !posiciones.containsKey(c)) {
                posiciones.put(c, i);
                reconocidas.add(titulos.get(i).trim());
            } else if (!titulos.get(i).isBlank()) {
                ignoradas.add(titulos.get(i).trim());
            }
        }
        if (!posiciones.containsKey(Columna.NOMBRE)) {
            throw new IllegalArgumentException(
                    "No encuentro la columna «nombre». La primera fila debe tener los títulos, p. ej.: nombre;stock;minimo");
        }

        List<Fila> filas = new ArrayList<>();
        Set<String> skusVistos = new HashSet<>();
        for (int n = primera + 1; n < lineas.size(); n++) {
            if (lineas.get(n).isBlank()) {
                continue;
            }
            if (filas.size() >= MAX_FILAS) {
                throw new IllegalArgumentException("Como máximo se pueden importar " + MAX_FILAS + " productos de una vez");
            }
            List<String> valores = partir(lineas.get(n), separador);
            filas.add(leerFila(n + 1, valores, posiciones, skusVistos));
        }
        if (filas.isEmpty()) {
            throw new IllegalArgumentException("Solo hay cabecera: añade al menos un producto debajo");
        }
        return new Resultado(filas, reconocidas, ignoradas);
    }

    private static Fila leerFila(int linea, List<String> valores, Map<Columna, Integer> pos, Set<String> skusVistos) {
        List<String> errores = new ArrayList<>();

        String nombre = texto(valores, pos, Columna.NOMBRE);
        if (nombre == null) {
            errores.add("Falta el nombre");
        } else if (nombre.length() > 160) {
            errores.add("El nombre es demasiado largo (máx. 160 letras)");
        }

        String sku = texto(valores, pos, Columna.SKU);
        if (sku != null) {
            sku = sku.toUpperCase(Locale.ROOT);
            if (sku.length() > 40) {
                errores.add("El código es demasiado largo (máx. 40)");
            } else if (!skusVistos.add(sku)) {
                errores.add("El código " + sku + " está repetido en el archivo");
            }
        }

        String categoria = recortar(texto(valores, pos, Columna.CATEGORIA), 80);
        String unidad = texto(valores, pos, Columna.UNIDAD);
        unidad = unidad == null ? "ud" : recortar(unidad.toLowerCase(Locale.ROOT), 20);

        int stock = entero(valores, pos, Columna.STOCK, "stock", errores, 0);
        Integer minimo = enteroOpcional(valores, pos, Columna.MINIMO, "mínimo", errores);
        Integer objetivo = enteroOpcional(valores, pos, Columna.OBJETIVO, "objetivo", errores);
        if (minimo != null && objetivo == null) {
            // Regla por defecto: reponer hasta el doble del mínimo (o hasta el stock actual si es mayor).
            objetivo = Math.max(minimo * 2, stock);
        }
        if (minimo == null && objetivo != null) {
            minimo = 0;
        }
        if (minimo != null && objetivo < minimo) {
            errores.add("El objetivo (" + objetivo + ") no puede ser menor que el mínimo (" + minimo + ")");
        }

        String distribuidora = recortar(texto(valores, pos, Columna.DISTRIBUIDORA), 120);
        BigDecimal precio = precio(texto(valores, pos, Columna.PRECIO), errores);
        int lote = entero(valores, pos, Columna.LOTE, "lote", errores, 1);
        if (lote < 1 || lote > 10_000) {
            errores.add("El lote debe estar entre 1 y 10.000");
        }
        if (distribuidora != null && precio == null) {
            errores.add("Indica el precio de compra para la distribuidora " + distribuidora);
        }

        return new Fila(linea, sku, nombre, categoria, unidad, stock, minimo, objetivo,
                distribuidora, precio, lote, errores);
    }

    // ---------- utilidades ----------

    static char detectarSeparador(String cabecera) {
        long tabs = cabecera.chars().filter(c -> c == '\t').count();
        long puntoYComa = cabecera.chars().filter(c -> c == ';').count();
        long comas = cabecera.chars().filter(c -> c == ',').count();
        if (tabs >= puntoYComa && tabs >= comas && tabs > 0) {
            return '\t';
        }
        return puntoYComa >= comas && puntoYComa > 0 ? ';' : ',';
    }

    /** Parte una línea respetando comillas: "Tornillo 4,5 mm" no se corta por la coma. */
    static List<String> partir(String linea, char separador) {
        List<String> campos = new ArrayList<>();
        StringBuilder actual = new StringBuilder();
        boolean entreComillas = false;
        for (int i = 0; i < linea.length(); i++) {
            char c = linea.charAt(i);
            if (c == '"') {
                if (entreComillas && i + 1 < linea.length() && linea.charAt(i + 1) == '"') {
                    actual.append('"'); // "" dentro de comillas = una comilla
                    i++;
                } else {
                    entreComillas = !entreComillas;
                }
            } else if (c == separador && !entreComillas) {
                campos.add(actual.toString());
                actual.setLength(0);
            } else {
                actual.append(c);
            }
        }
        campos.add(actual.toString());
        return campos;
    }

    static Columna columnaPara(String titulo) {
        String limpio = normalizar(titulo);
        for (Columna c : Columna.values()) {
            if (c.alias.contains(limpio)) {
                return c;
            }
        }
        return null;
    }

    /** «Stock mínimo» → «stockminimo»: sin tildes, sin espacios ni símbolos, en minúsculas. */
    static String normalizar(String s) {
        String sinTildes = Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return sinTildes.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }

    private static String texto(List<String> valores, Map<Columna, Integer> pos, Columna c) {
        Integer i = pos.get(c);
        if (i == null || i >= valores.size()) {
            return null;
        }
        String v = valores.get(i).trim();
        return v.isEmpty() ? null : v;
    }

    private static String recortar(String s, int max) {
        return s == null || s.length() <= max ? s : s.substring(0, max);
    }

    private static int entero(List<String> valores, Map<Columna, Integer> pos, Columna c, String nombre,
                              List<String> errores, int porDefecto) {
        Integer v = enteroOpcional(valores, pos, c, nombre, errores);
        return v == null ? porDefecto : v;
    }

    private static Integer enteroOpcional(List<String> valores, Map<Columna, Integer> pos, Columna c, String nombre,
                                          List<String> errores) {
        String v = texto(valores, pos, c);
        if (v == null) {
            return null;
        }
        try {
            // "12,0" o "12.0" (Excel a veces añade decimales) también valen
            BigDecimal numero = new BigDecimal(v.replace(',', '.'));
            int entero = numero.intValueExact();
            if (entero < 0) {
                errores.add("El " + nombre + " no puede ser negativo");
                return null;
            }
            if (entero > ProductoDtos.MAX_STOCK) {
                errores.add("El " + nombre + " " + entero + " es demasiado grande");
                return null;
            }
            return entero;
        } catch (NumberFormatException | ArithmeticException e) {
            errores.add("El " + nombre + " «" + v + "» no es un número entero");
            return null;
        }
    }

    static BigDecimal precio(String v, List<String> errores) {
        if (v == null) {
            return null;
        }
        String limpio = v.replace("€", "").replace(" ", "").trim();
        // "1.234,56" (formato español) → "1234.56"
        if (limpio.contains(",") && limpio.contains(".")) {
            limpio = limpio.replace(".", "");
        }
        limpio = limpio.replace(',', '.');
        if (PRECIO_ENORME.matcher(limpio).matches()) {
            errores.add("El precio «" + v + "» es demasiado grande");
            return null;
        }
        if (!FORMATO_PRECIO.matcher(limpio).matches()) {
            errores.add("El precio «" + v + "» no es un número");
            return null;
        }
        try {
            BigDecimal precio = new BigDecimal(limpio).setScale(2, java.math.RoundingMode.HALF_UP);
            if (precio.compareTo(new BigDecimal("99999999")) > 0) {
                errores.add("El precio «" + v + "» es demasiado grande");
                return null;
            }
            if (precio.signum() < 0) {
                errores.add("El precio no puede ser negativo");
                return null;
            }
            return precio;
        } catch (NumberFormatException | ArithmeticException e) {
            errores.add("El precio «" + v + "» no es un número");
            return null;
        }
    }
}
