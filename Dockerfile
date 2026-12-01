# Imagen para publicar Vencejo en un solo servicio (Render, Railway, Fly.io...).
# Se construye en tres fases y la imagen final solo lleva Java y el .jar.
#
#   docker build -t vencejo .
#   docker run -p 8080:8080 -e DB_URL=... -e DB_USER=... -e DB_PASSWORD=... vencejo

# 1) Pantallas: compila React a archivos estáticos (HTML, JS, CSS)
FROM node:22-alpine AS frontend
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# 2) Backend: mete esos archivos en /static de Spring Boot y empaqueta el .jar
FROM maven:3.9-eclipse-temurin-21 AS backend
WORKDIR /app
# Primero solo el pom.xml y las dependencias: Docker guarda esta capa en caché y, si no cambias
# el pom, el siguiente despliegue no vuelve a descargar todo Maven (despliegues más rápidos)
COPY backend/pom.xml ./
RUN mvn -q -B dependency:go-offline
COPY backend/src ./src
COPY --from=frontend /app/dist ./src/main/resources/static
RUN mvn -q -B package -DskipTests

# 3) Imagen final: solo el JRE y el .jar
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
# La app NO corre como "root": si alguien encontrara un fallo, tendría los mínimos permisos posibles
RUN addgroup -S vencejo && adduser -S vencejo -G vencejo
COPY --from=backend --chown=vencejo:vencejo /app/target/*.jar app.jar
USER vencejo
# El plan gratis de Render da 512 MB de RAM. Java no solo usa el "heap": también metaspace, hilos y
# código compilado. Con el heap al 60 % queda margen para el resto y Render no mata el proceso.
#   -XX:+UseSerialGC            recolector de basura más ligero (para 1 CPU es el adecuado)
#   -XX:TieredStopAtLevel=1     compila menos agresivamente: arranca antes y usa menos memoria
#   -XX:ReservedCodeCacheSize   limita la memoria para código compilado
#   -XX:+ExitOnOutOfMemoryError si aun así se queda sin memoria, se cierra y Render lo reinicia limpio
ENV JAVA_OPTS="-XX:MaxRAMPercentage=60 -XX:+UseSerialGC -Xss512k -XX:TieredStopAtLevel=1 -XX:ReservedCodeCacheSize=48m -XX:+ExitOnOutOfMemoryError"
EXPOSE 8080
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
