# Bin Directory

Esta carpeta contiene las librerías y binarios necesarios para ejecutar simulaciones DEVS.

## Contenido

### xdevs.jar
JAR del framework xDEVS para Java, requerido para compilar y ejecutar simulaciones Java.

- **Repositorio**: https://github.com/iscar-ucm/xdevs
- **Uso**: Automáticamente incluido en el classpath durante compilación y ejecución
- **Ubicación en Docker**: `/var/www/html/devsforge/bin/xdevs.jar`

## Docker

✅ **El archivo `xdevs.jar` está incluido en el repositorio** en esta carpeta `bin/`.

- Durante el build de Docker, el archivo se copia automáticamente al contenedor
- No se requiere ninguna acción manual
- Si necesitas actualizar el JAR, reemplaza el archivo `bin/xdevs.jar` y reconstruye la imagen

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
