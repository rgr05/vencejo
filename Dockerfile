# Imagen para publicar Vencejo en un solo servicio (Render, Railway, Fly.io...).
# Se construye en tres fases y la imagen final solo lleva Java y el .jar.
#
#   docker build -t vencejo .
#   docker run -p 8080:8080 -e DB_URL=... -e DB_USER=... -e DB_PASSWORD=... vencejo

# 1) Pantallas: compila React a archivos estáticos (HTML, JS, CSS)
FROM node:22-alpine AS frontend
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# 2) Backend: mete esos archivos en /static de Spring Boot y empaqueta el .jar
FROM maven:3.9-eclipse-temurin-21 AS backend
WORKDIR /app
COPY backend/pom.xml ./
COPY backend/src ./src
COPY --from=frontend /app/dist ./src/main/resources/static
RUN mvn -q package -DskipTests

# 3) Imagen final: solo el JRE y el .jar
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=backend /app/target/*.jar app.jar
# El plan gratis de Render da 512 MB de RAM: limitamos Java para que quepa con holgura
ENV JAVA_OPTS="-XX:MaxRAMPercentage=70 -XX:+UseSerialGC -Xss512k -XX:TieredStopAtLevel=1"
EXPOSE 8080
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
