# Bin Directory

Esta carpeta contiene las librerías y binarios necesarios para ejecutar simulaciones DEVS.

## Contenido

### xdevs.jar
JAR del framework xDEVS para Java, requerido para compilar y ejecutar simulaciones Java.

- **Repositorio**: https://github.com/iscar-ucm/xdevs
- **Uso**: Automáticamente incluido en el classpath durante compilación y ejecución
- **Ubicación en Docker**: `/var/www/html/devsforge/bin/xdevs.jar`

## Docker

En la imagen Docker, este archivo se genera automáticamente durante el build:
1. Se clona el repositorio de xDEVS
2. Se compila con Maven (`mvn clean package`)
3. Se copia el JAR resultante a esta carpeta

## Instalación Local

Para ejecutar simulaciones Java en tu máquina local (fuera de Docker):

1. Descargar o compilar xDEVS para Java desde https://github.com/iscar-ucm/xdevs
2. Colocar el archivo `xdevs.jar` en esta carpeta (`bin/`)
3. Las simulaciones Java podrán compilarse y ejecutarse correctamente

## Verificación

Para verificar que el JAR está correctamente instalado:

```bash
# En Docker
docker exec devsforge-container ls -lh /var/www/html/devsforge/bin/xdevs.jar

# En Windows (local)
dir bin\xdevs.jar

# En Linux/macOS (local)
ls -lh bin/xdevs.jar
```
