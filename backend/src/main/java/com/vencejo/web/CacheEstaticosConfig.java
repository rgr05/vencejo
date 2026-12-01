package com.vencejo.web;

import java.time.Duration;

import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Caché del navegador para los archivos de React.
 *
 * Vite pone una "huella" en el nombre de cada archivo (p. ej. /assets/index-3f9a1c.js): si el contenido
 * cambia, cambia el nombre. Por eso el navegador puede guardarlos un año sin preguntar, y las visitas
 * siguientes cargan al instante y no gastan ancho de banda del servidor.
 *
 * index.html NO lleva huella, así que se revisa siempre (no-cache) para que una versión nueva se vea enseguida.
 */
@Configuration
public class CacheEstaticosConfig implements WebMvcConfigurer {

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/assets/**")
                .addResourceLocations("classpath:/static/assets/")
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable());
        // Lector de albaranes (OCR): ~6 MB que no cambian salvo al subir de versión (la carpeta lleva la versión)
        registry.addResourceHandler("/ocr/**")
                .addResourceLocations("classpath:/static/ocr/")
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePublic());
        registry.addResourceHandler("/index.html")
                .addResourceLocations("classpath:/static/")
                .setCacheControl(CacheControl.noCache());
    }
}
