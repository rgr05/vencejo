package com.vencejo.web;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * En la versión publicada, el mismo servidor Spring Boot sirve la API y las pantallas de React
 * (el Dockerfile copia el "build" de React en /static).
 *
 * React Router cambia la dirección del navegador a /pedidos, /inventario... sin pedir nada al servidor.
 * Pero si alguien recarga la página o abre un enlace directo a /pedidos, el navegador sí lo pide al
 * servidor, y ahí no hay ningún archivo "pedidos". Este controlador responde con index.html para
 * esas rutas y React se encarga del resto.
 *
 * Solo coge rutas sin punto (así no toca /assets/app.js ni /favicon.ico) y nunca /api.
 */
@Controller
public class SpaController {

    @GetMapping({"/inventario", "/movimientos", "/pedidos", "/temporada", "/distribuidoras", "/escanear", "/portal",
            "/bienvenida"})
    public String pantallaDeReact() {
        return "forward:/index.html";
    }
}
