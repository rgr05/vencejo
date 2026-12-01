package com.vencejo;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling // activa las tareas @Scheduled (agente diario, entregas simuladas)
public class VencejoApplication {

    public static void main(String[] args) {
        SpringApplication.run(VencejoApplication.class, args);
    }
}
