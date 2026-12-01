package com.vencejo.producto;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Limpia y valida los códigos de barras que llegan de la cámara, de un lector USB o tecleados a mano.
 *
 * - Se quitan espacios y guiones de los extremos y se pasa a mayúsculas, para que "8412345678905 "
 *   y "8412345678905" sean el mismo código.
 * - Solo se aceptan letras, números, guiones y puntos (4 a 32 caracteres). Así nada raro llega a la
 *   base de datos ni a la pantalla.
 * - Los códigos de supermercado (EAN-13, EAN-8, UPC-A y GTIN-14) llevan un último dígito de control.
 *   Si no cuadra, el código está mal leído o mal tecleado y se rechaza en vez de guardarlo.
 * - Un UPC-A (12 dígitos, típico de productos de EE. UU.) se guarda como EAN-13 añadiendo un 0 delante:
 *   es el mismo producto, y así la cámara lo encuentra lo lea como lo lea.
 */
public final class CodigoBarras {

    public static final int MAX_LONGITUD = 32;
    private static final Pattern PERMITIDO = Pattern.compile("[0-9A-Z.\\-]{4," + MAX_LONGITUD + "}");
    private static final Pattern SOLO_DIGITOS = Pattern.compile("\\d+");

    private CodigoBarras() {}

    /**
     * Devuelve el código listo para guardar o buscar.
     *
     * @throws IllegalArgumentException si el código no es válido (la API lo convierte en un 400 con el mensaje)
     */
    public static String normalizar(String entrada) {
        if (entrada == null) {
            throw new IllegalArgumentException("Falta el código de barras");
        }
        String codigo = entrada.strip().toUpperCase(Locale.ROOT);
        if (codigo.length() > MAX_LONGITUD || !PERMITIDO.matcher(codigo).matches()) {
            throw new IllegalArgumentException(
                    "El código de barras solo puede tener letras, números, guiones o puntos (de 4 a 32)");
        }
        if (SOLO_DIGITOS.matcher(codigo).matches()) {
            int n = codigo.length();
            if ((n == 8 || n == 12 || n == 13 || n == 14) && !digitoControlCorrecto(codigo)) {
                throw new IllegalArgumentException("El código " + codigo
                        + " no es válido (el último dígito no cuadra). Vuelve a escanearlo o revísalo.");
            }
            if (n == 12) {
                codigo = "0" + codigo; // UPC-A -> EAN-13
            }
        }
        return codigo;
    }

    /** Versión que admite vacío: null o "" significan "sin código". */
    public static String normalizarOpcional(String entrada) {
        return entrada == null || entrada.isBlank() ? null : normalizar(entrada);
    }

    /**
     * Algoritmo GS1 (el mismo para EAN-8, UPC-A, EAN-13 y GTIN-14): empezando por la derecha sin contar
     * el dígito de control, los dígitos se multiplican alternando por 3 y por 1; el control es lo que
     * falta para llegar a la siguiente decena.
     */
    static boolean digitoControlCorrecto(String digitos) {
        int suma = 0;
        int ultimo = digitos.length() - 1;
        for (int i = ultimo - 1, peso = 3; i >= 0; i--, peso = 4 - peso) {
            suma += (digitos.charAt(i) - '0') * peso;
        }
        int control = (10 - suma % 10) % 10;
        return control == digitos.charAt(ultimo) - '0';
    }
}
