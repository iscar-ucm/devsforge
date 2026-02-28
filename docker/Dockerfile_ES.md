# 🐳 Docker - devsforge# Pasos para construir y ejecutar la imagen Docker

## 🏗️ Construir la Imagen Docker

### Paso 1: Navegar a la carpeta raíz del proyecto

Abre PowerShell y ejecuta:

```powershell
cd c:\..\devsforge
```

### Paso 2: Construir la imagen

**Importante**: El build se ejecuta desde la carpeta raíz `devsforge`, pero usando el Dockerfile de la carpeta `docker`:

```powershell
docker build -t devsforge-apache -f docker/Dockerfile .
```

**Parámetros:**
- `-t devsforge-apache`: Nombre de la imagen
- `-f docker/Dockerfile`: Ubicación del Dockerfile
- `.`: Contexto de build (carpeta actual = devsforge)

**Nota**: La construcción puede tardar varios minutos la primera vez (descarga Ubuntu, instala Apache, PHP, Java, Python, Rust y sus respectivos frameworks DEVS: xdevs.py y xdevs.rs).

---

## 🚀 Ejecutar el Contenedor

### Iniciar el contenedor con Volume compartido

**Limpiar la carpeta y crear vacía (recomendado para primera ejecución)**

```powershell
# Eliminar la carpeta devsforge si existe (incluyendo la carpeta padre)
Remove-Item -Path C:\devsforge -Recurse -Force -ErrorAction SilentlyContinue

# Crear la carpeta vacía
New-Item -ItemType Directory -Path C:\devsforge\code -Force

# Ejecutar el contenedor
docker run -d -p 8090:80 --name devsforge-container -v C:\devsforge\code:/var/www/html/devsforge/code devsforge-apache
```

**Parámetros:**
- `-d`: Ejecuta en segundo plano (detached mode)
- `-p 8090:80`: Mapea el puerto 80 del contenedor al puerto 8090 de Windows
- `--name devsforge-container`: Nombre del contenedor
- `-v C:\devsforge\code:/var/www/html/devsforge/code`: **Monta la carpeta local `code` como volumen** en el contenedor
- `devsforge-apache`: Nombre de la imagen

**Explicación de comandos:**
- `Remove-Item`: Elimina recursivamente toda la carpeta y su contenido
- `-Force`: Fuerza la eliminación sin confirmar
- `-ErrorAction SilentlyContinue`: No muestra error si la carpeta no existe
- `Test-Path`: Verifica si la ruta existe
- `New-Item`: Crea una nueva carpeta vacía

**Nota importante**: Docker copiará automáticamente los archivos pre-poblados de la imagen cuando montes el volumen. El contenedor ejecuta un script de inicialización que detecta si la carpeta está vacía y copia los archivos desde un backup interno de la imagen.

### Para Linux

```bash
docker run -d -p 8090:80 --name devsforge-container -v /path/to/devsforge/code:/var/www/html/devsforge/code devsforge-apache
```

---

## 🌐 Acceder a la Aplicación

Una vez que el contenedor esté en ejecución, abre tu navegador y accede a:

```
http://localhost:8090/devsforge
```

---

## 🛠️ Comandos Útiles

### Ver contenedores en ejecución
```powershell
docker ps
```

### Ver todos los contenedores (incluidos los detenidos)
```powershell
docker ps -a
```

### Ver logs del contenedor
```powershell
docker logs devsforge-container
```

### Ver logs en tiempo real
```powershell
docker logs -f devsforge-container
```

### Detener el contenedor
```powershell
docker stop devsforge-container
```

### Iniciar el contenedor detenido
```powershell
docker start devsforge-container
```

### Reiniciar el contenedor
```powershell
docker restart devsforge-container
```

### Eliminar el contenedor
```powershell
docker stop devsforge-container
docker rm devsforge-container
```

### Eliminar la imagen
```powershell
docker rmi devsforge-apache
```

### Limpiar carpeta code completamente

```powershell
# Eliminar TODO (incluyendo la carpeta devsforge)
Remove-Item -Path C:\devsforge -Recurse -Force -ErrorAction SilentlyContinue

# Crear carpeta vacía
New-Item -ItemType Directory -Path C:\devsforge\code -Force

# Verificar que está vacía
Get-ChildItem -Path C:\devsforge\code
```

---

## 🔍 Depuración

### Entrar al contenedor (modo interactivo)
```powershell
docker exec -it devsforge-container bash
```

### Verificar versiones instaladas
```powershell
# PHP
docker exec devsforge-container php -v

# Python
docker exec devsforge-container python3 --version

# Java
docker exec devsforge-container java -version

# Maven
docker exec devsforge-container mvn -version

# xDEVS para Java (verificar JAR - solo si fue proporcionado manualmente)
docker exec devsforge-container ls -lh /var/www/html/devsforge/bin/xdevs.jar 2>/dev/null || echo "xdevs.jar no encontrado - debe ser proporcionado manualmente"

# Rust
docker exec devsforge-container rustc --version

# Cargo
docker exec devsforge-container cargo --version

# xdevs.py
docker exec devsforge-container pip list | grep xdevs

# xdevs.rs (verificar que el repositorio existe)
docker exec devsforge-container ls -la /opt/xdevs.rs
```

### Ver archivos en el contenedor
```powershell
# Listar archivos en devsforge
docker exec devsforge-container ls -la /var/www/html/devsforge

# Listar archivos en carpeta code
docker exec devsforge-container ls -la /var/www/html/devsforge/code
```

### Verificar permisos de la carpeta code
```powershell
docker exec devsforge-container ls -la /var/www/html/devsforge/code
```

### Ver estado de Apache
```powershell
docker exec devsforge-container service apache2 status
```

---

## 🔄 Reconstruir Después de Cambios

Si modificas archivos del proyecto:

```powershell
# 1. Detener y eliminar el contenedor actual
docker stop devsforge-container
docker rm devsforge-container

# 2. Eliminar la imagen anterior (opcional)
docker rmi devsforge-apache

# 3. Reconstruir la imagen desde la carpeta raíz del proyecto
cd c:\xampp\htdocs\devsforge
docker build -t devsforge-apache -f docker/Dockerfile .

# 4. Ejecutar el nuevo contenedor con volumen compartido
docker run -d -p 8090:80 --name devsforge-container -v C:\devsforge\code:/var/www/html/devsforge/code devsforge-apache
```

**Importante**: El paso 4 incluye el volumen bind (`-v C:\devsforge\code:/var/www/html/devsforge/code`). Sin esta opción, la carpeta `code` no estará sincronizada con tu máquina base.

---

## 📦 Contenido de la Imagen

La imagen Docker incluye:

- **Sistema Operativo**: Ubuntu 22.04
- **Servidor Web**: Apache 2
- **PHP**: Última versión con extensiones:
  - php-cli
  - php-mbstring
  - php-xml
  - libapache2-mod-php
- **Java**: OpenJDK (default-jdk) + Maven
- **xDEVS para Java**: Framework DEVS para Java
  - ✅ **INCLUIDO en el repositorio**: `bin/xdevs.jar`
  - El repositorio https://github.com/iscar-ucm/xdevs no tiene `pom.xml` en la raíz (no se puede compilar automáticamente)
  - El JAR se copia automáticamente durante el build de Docker desde `bin/`
  - Ubicación en el contenedor: `/var/www/html/devsforge/bin/xdevs.jar`
  - Ver `bin/README_ES.md` para más detalles
- **Python 3**: Con pip
- **xdevs.py**: Framework DEVS instalado desde GitHub
- **Rust**: Última versión estable con Cargo (rustup)
- **xdevs.rs**: Framework DEVS para Rust clonado desde GitHub (/opt/xdevs.rs)
  - ⚠️ **Nota importante**: xdevs.rs se clona pero NO se compila durante el build de la imagen para evitar problemas SSL con crates.io en ambientes corporativos
  - **Soporta dos tipos de simulación**:
    * **Sequential**: Usa xdevs básico (dependencia única)
    * **Real Time**: Usa xdevs[rt] + tokio + tracing + tracing-subscriber
  - La compilación ocurre automáticamente en la primera ejecución de un proyecto Rust (cargo run)
  - Primera ejecución Sequential: ~2-3 minutos (compilación + descarga de dependencias)
  - Primera ejecución Real Time: ~3-4 minutos (más dependencias: tokio, tracing)
  - Ejecuciones posteriores: < 5 segundos
- **Herramientas de compilación**: build-essential, pkg-config, libssl-dev (requerido para tokio)
- **Herramientas**: git, curl, wget, unzip

---

## 📁 Carpetas y Permisos

### Estructura en el contenedor:
```
/var/www/html/devsforge/
├── app/
├── assets/
├── bin/            # Contiene xdevs.jar para Java
├── code/           # VOLUME - Sincronizado con máquina base (pre-poblado con archivos iniciales)
├── layout/
├── lib/
└── *.php
```

### Carpeta `code` como VOLUME:
- **Tipo**: Volume Docker (sincronización bidireccional)
- **Ruta en contenedor**: `/var/www/html/devsforge/code`
- **Ruta en Windows**: `C:\devsforge\code` (o la que configures)
- **Ruta en Linux**: `/path/to/devsforge/code` (o la que configures)
- **Contenido inicial**: Se copia con todos los archivos del origen durante la construcción de la imagen (Generator.java, generator.py, etc.)
- **Sincronización**: Bidireccional (archivos compartidos en tiempo real)
- **Permisos**: Completos (777) para lectura, escritura y ejecución
- **Uso**: 
  - Guardar archivos desde la aplicación
  - Editar archivos
  - Eliminar archivos
  - Ejecutar comandos Java y Python
  - Crear archivos de logs
  - Crear archivos compilados (.class)

---

## 🐛 Solución de Problemas

### El contenedor no inicia
```powershell
# Ver logs de error
docker logs devsforge-container

# Verificar que el puerto 8090 no esté en uso
netstat -ano | findstr :8090
```

### No puedo acceder a http://localhost:8090/devsforge
1. Verifica que el contenedor esté corriendo: `docker ps`
2. Verifica los logs: `docker logs devsforge-container`
3. Intenta acceder solo a: `http://localhost:8090`
4. Reinicia el contenedor: `docker restart devsforge-container`

### Errores de permisos en carpeta code
```powershell
# Ajustar permisos manualmente
docker exec devsforge-container chmod -R 777 /var/www/html/devsforge/code
docker exec devsforge-container chown -R www-data:www-data /var/www/html/devsforge/code
```

### Apache no responde
```powershell
# Reiniciar Apache dentro del contenedor
docker exec devsforge-container service apache2 restart
```

### Error de certificados SSL durante el build (Rust)

**Error esperado (versiones antiguas del Dockerfile):**
```
curl: (60) SSL certificate problem: self-signed certificate in certificate chain
error: failed to download from `https://index.crates.io/config.json`
[77] Problem with the SSL CA cert (path? access rights?)
```

**Causa:** El Dockerfile intentaba compilar xdevs.rs durante el build (`cargo build --release`), lo que requiere descargar dependencias de crates.io. Los proxies corporativos con certificados auto-firmados bloquean estas descargas.

**Solución implementada (versión actual):**

El Dockerfile **ya NO compila xdevs.rs durante el build**. La estrategia actual es:

1. **Durante el build**: Solo se clona el repositorio xdevs.rs desde GitHub
   - `git clone` funciona correctamente con `http.sslVerify false`
   - NO se ejecuta `cargo build` → NO hay problemas SSL
   
2. **Durante la primera ejecución**: La compilación ocurre automáticamente
   - Cuando ejecutes un proyecto Rust por primera vez (`cargo run`)
   - El contenedor está en ejecución → ambiente de red puede ser diferente
   - Tarda ~2-3 minutos la primera vez
   - Ejecuciones posteriores son rápidas (< 5 segundos)

**Si el build sigue fallando:**

1. **Verificar conectividad en Docker:**
   ```powershell
   docker run --rm alpine ping -c 3 8.8.8.8
   ```

2. **Verificar que solo clona (NO compila):**
   - El Dockerfile NO debe tener `cargo build --release`
   - Solo debe tener: `git clone https://github.com/iscar-ucm/xdevs.rs.git /opt/xdevs.rs`

3. **Limpiar caché y reconstruir:**
   ```powershell
   docker system prune -a
   docker build -t devsforge-apache -f docker/Dockerfile .
   ```

**Si la primera ejecución de Rust dentro del contenedor falla:**

1. **Ver logs del contenedor:**
   ```powershell
   docker logs -f devsforge-container
   ```

2. **Ejecutar manualmente dentro del contenedor:**
   ```powershell
   docker exec -it devsforge-container bash
   cd /opt/xdevs.rs
   cargo build --release  # Ver el error completo
   ```

3. **Configurar proxy dentro del contenedor** (si aplica):
   ```bash
   export HTTP_PROXY=http://tu-proxy:puerto
   export HTTPS_PROXY=http://tu-proxy:puerto
   cargo build --release
   ```

**Nota:** La versión actual del Dockerfile instala Rust desde binarios precompilados (.tar.gz) y configura Git temporalmente con `http.sslVerify false` solo para clonar repositorios, evitando todos los problemas SSL durante el build.

---

## 🧹 Limpieza Completa

Para limpiar todo y empezar de cero:

```powershell
# Detener y eliminar contenedor
docker stop devsforge-container
docker rm devsforge-container

# Eliminar imagen
docker rmi devsforge-apache

# Limpiar sistema Docker (opcional)
docker system prune -a
```

---

## 📝 Notas Importantes

1. **Puerto**: La aplicación se ejecuta en `http://localhost:8090/devsforge` (no 8080)
2. **Volumen Bind**: La carpeta `code` está configurada como VOLUME en el Dockerfile y se pre-puebla con archivos durante la construcción de la imagen.
3. **Carpeta local requerida**: Crea la carpeta `C:\devsforge\code` (Windows) o `~/devsforge/code` (Linux) antes de ejecutar el contenedor.
4. **Script de inicialización**: El contenedor ejecuta un script que copia automáticamente los archivos iniciales a la carpeta compartida si está vacía.
5. **Archivos iniciales**: En la primera ejecución, los archivos se copiarán automáticamente. Verifica los logs si no aparecen: `docker logs -f devsforge-container`
6. **Sincronización bidireccional**: Los cambios en `C:\devsforge\code` se reflejan en `/var/www/html/devsforge/code` del contenedor y viceversa en tiempo real.
7. **Carpeta docker**: Esta carpeta NO se copia al contenedor, evitando duplicación innecesaria.
8. **Actualizaciones**: Cada vez que reconstruyas la imagen, se instalará la última versión de xdevs.py y xdevs.rs desde GitHub.
9. **Rust y Cargo**: Configurados para funcionar con el usuario www-data. Los proyectos Rust pueden usar xdevs.rs como dependencia local desde `/opt/xdevs.rs`.
10. **Lenguajes soportados**: La imagen ahora soporta completamente Java, Python y Rust con sus respectivos frameworks DEVS.
11. **Primera ejecución de Rust (⚠️ IMPORTANTE)**: xdevs.rs se clona durante el build pero NO se compila para evitar problemas SSL. La compilación ocurre automáticamente en la **primera ejecución** de un proyecto Rust dentro del contenedor (`cargo run`). Tiempos según tipo de simulación:
    - **Sequential**: ~2-3 minutos la primera vez (descarga xdevs + compilación)
    - **Real Time**: ~3-4 minutos la primera vez (descarga xdevs[rt] + tokio + tracing + tracing-subscriber + compilación)
    - **Ejecuciones posteriores**: < 5 segundos (ambos tipos)
12. **Certificados SSL (Ambientes Corporativos)**: El Dockerfile instala Rust desde binarios precompilados (.tar.gz) usando `wget --no-check-certificate`, evitando rustup. Git se configura temporalmente con `http.sslVerify false` solo para clonar xdevs.rs. NO se ejecuta `cargo build` durante el build de la imagen para evitar problemas con certificados SSL al acceder a crates.io. La compilación se pospone hasta la primera ejecución dentro del contenedor donde el ambiente de red puede ser diferente.

---

## 💾 Volumen Bind para Compartir Archivos

La carpeta `code` está configurada como un **VOLUME** en el Dockerfile, permitiendo sincronización bidireccional con tu máquina base. 

**Importante**: Durante la construcción de la imagen Docker, la carpeta `code` se pre-pobla con todos los archivos del origen (Generator.java, generator.py, processor.py, transducer.py, etc.). El contenedor ejecuta un script de inicialización que:

1. **Detecta** si la carpeta compartida `/var/www/html/devsforge/code` está vacía
2. **Copia automáticamente** los archivos desde un backup interno si la carpeta está vacía
3. **Sincroniza** los cambios en tiempo real con tu máquina base (`C:\devsforge\code` o `~/devsforge/code`)

Esto garantiza que los archivos iniciales siempre estén disponibles en tu máquina base cuando montes el volumen por primera vez.

### ¿Qué es un Bind Volume?

Un Bind Volume monta una carpeta de tu máquina base directamente en el contenedor. Los cambios se sincronizan automáticamente en ambas direcciones.

### Ventajas:
- ✅ Los archivos iniciales se copian desde la imagen Docker al montar el volumen
- ✅ Los archivos generados en el contenedor aparecen en tu máquina base
- ✅ Los archivos que agregas en tu máquina base aparecen en el contenedor
- ✅ Sin necesidad de copiar archivos manualmente
- ✅ Perfecto para desarrollo y depuración

### Crear la carpeta en tu máquina (si no existe)

**Windows (PowerShell):**
```powershell
New-Item -ItemType Directory -Path C:\devsforge\code -Force
```

**Linux:**
```bash
mkdir -p ~/devsforge/code
```

### Ejecutar el contenedor con volumen compartido

**Windows (PowerShell):**
```powershell
docker run -d -p 8090:80 --name devsforge-container -v C:\devsforge\code:/var/www/html/devsforge/code devsforge-apache
```

**Linux:**
```bash
docker run -d -p 8090:80 --name devsforge-container -v ~/devsforge/code:/var/www/html/devsforge/code devsforge-apache
```

### Primera ejecución: Copiar archivos iniciales

En la primera ejecución, el contenedor ejecuta un script de inicialización que:

1. Detecta si la carpeta `/var/www/html/devsforge/code` está vacía
2. Si está vacía, copia automáticamente los archivos desde un backup interno
3. Ajusta los permisos correctamente
4. Inicia Apache

Los cambios se reflejarán automáticamente en `C:\devsforge\code` (o `~/devsforge/code` en Linux) gracias al volumen bind.

**Para verificar que se copiaron correctamente (espera unos segundos después de iniciar el contenedor):**

**Windows:**
```powershell
Get-ChildItem -Path C:\devsforge\code -Recurse
```

**Linux:**
```bash
ls -la ~/devsforge/code/
```

Deberías ver archivos como:
- Generator.java
- generator.py
- processor.py
- transducer.py
- Y todos los demás archivos del origen

**Si no aparecen los archivos inmediatamente:**

1. Verifica los logs del contenedor: `docker logs -f devsforge-container`
2. Espera a que aparezca el mensaje "Archivos copiados exitosamente"
3. Vuelve a listar la carpeta `C:\devsforge\code`

### Verificar que el volumen está montado correctamente

```powershell
docker inspect devsforge-container | findstr -A 5 "Mounts"
```

Deberías ver algo como:
```
"Mounts": [
    {
        "Type": "bind",
        "Source": "C:\\devsforge\\code",
        "Destination": "/var/www/html/devsforge/code",
        "Mode": "rw",
        "RW": true
    }
]
```

---

## ℹ️ Información Adicional

- **Zona horaria**: America/Lima (configurable en Dockerfile)
- **Usuario web**: www-data
- **Logs de Apache**: `/var/log/apache2/access.log` y `/var/log/apache2/error.log`
- **mod_rewrite**: Habilitado para .htaccess

---

Para más información sobre Docker, visita: https://docs.docker.com/
