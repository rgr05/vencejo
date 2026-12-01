package com.vencejo.portal;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.regex.Pattern;

/**
 * El "enlace secreto" con el que una distribuidora entra en su portal, sin usuario ni contraseña.
 *
 * - Son 32 bytes aleatorios de SecureRandom (256 bits): adivinarlo es imposible en la práctica.
 * - En la base de datos solo se guarda su huella SHA-256. Quien vea la base de datos no puede entrar.
 * - Va en la parte "#..." de la dirección (/portal#XXXX). El navegador NUNCA envía esa parte al servidor,
 *   así que no queda en registros de acceso ni se filtra a otras webs. La página lo lee y lo manda
 *   en la cabecera X-Portal-Token.
 */
final class EnlacePortal {

    /** 32 bytes en Base64 para URL y sin "=" final ocupan siempre 43 caracteres. */
    private static final Pattern FORMATO = Pattern.compile("[A-Za-z0-9_-]{43}");
    private static final SecureRandom ALEATORIO = new SecureRandom();

    private EnlacePortal() {
    }

    static String nuevoSecreto() {
        byte[] bytes = new byte[32];
        ALEATORIO.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    /** Comprobación barata ANTES de ir a la base de datos: lo que no tiene la forma correcta, ni se busca. */
    static boolean tieneFormatoValido(String secreto) {
        return secreto != null && FORMATO.matcher(secreto).matches();
    }

    static String huella(String secreto) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(secreto.getBytes(StandardCharsets.US_ASCII));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("Java siempre trae SHA-256", e);
        }
    }
}
