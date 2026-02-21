# 🐳 DEVSFORGE - Guía de Instalación y Uso

Documentación completa para construir y ejecutar **devsforge** en Docker con scripts automatizados.

**Repositorio**: https://github.com/iscar-ucm/devsforge

---

## ⚡ Quick Start

### Clonar el Repositorio
```bash
git clone https://github.com/iscar-ucm/devsforge.git
cd devsforge
```

### Ejecutar Inmediatamente
- **Windows (Recomendado)**: `.\run_devsforge_init.cmd`
- **Windows (PowerShell)**: `powershell -ExecutionPolicy RemoteSigned -File run_devsforge.ps1`
- **Windows (CMD)**: `run_devsforge.bat`
- **Linux/macOS**: `bash run_devsforge.sh`

### Acceso a la Aplicación (URL por Defecto)
```
http://localhost:8090/devsforge
```

> **📁 Nota**: El código de ejemplo se encuentra en el volumen compartido:
> - **Windows**: `C:\devsforge\code`
> - **Linux**: `~/devsforge/code` (o `/home/tu-usuario/devsforge/code`)
> - **macOS**: `~/devsforge/code` (o `/Users/tu-usuario/devsforge/code`)

---

## 📋 Tabla de Contenidos

1. [Requisitos](#-requisitos)
2. [Instalación de Requisitos](#-instalación-de-requisitos)
3. [Archivos de Ejecución](#-archivos-de-ejecución)
4. [Uso del Script](#-uso-del-script)
5. [Configuración](#-configuración)
6. [Acceso a la Aplicación](#-acceso-a-la-aplicación)
7. [Comandos Útiles](#-comandos-útiles)
8. [Solución de Problemas](#-solución-de-problemas)
9. [Estructura del Proyecto](#-estructura-del-proyecto)

---

## ✅ Requisitos

### Hardware Mínimo
- **CPU**: Procesador dual-core o superior
- **RAM**: 4 GB mínimo (8 GB recomendado)
- **Espacio en disco**: 10 GB mínimo para la imagen Docker

### Software Requerido
- **Docker Desktop** (versión 4.0 o superior)
  - En Windows: Requiere WSL 2 o Hyper-V
  - En macOS: Apple Silicon o Intel
  - En Linux: Docker Engine
- **PowerShell 5.1** (para Windows con .ps1)
- **CMD/MS-DOS** (para Windows con .bat)
- **Bash** (para Linux/macOS con .sh)

---

## 🔧 Instalación de Requisitos

### Windows - Instalar Docker Desktop

#### Opción 1: Descarga Directa
1. Accede a https://www.docker.com/products/docker-desktop
2. Descarga **Docker Desktop for Windows**
3. Ejecuta el instalador
4. Reinicia tu computadora cuando se solicite

#### Opción 2: Usando Package Manager (winget)
```powershell
winget install Docker.DockerDesktop
```

#### Verificar Instalación
```powershell
docker --version
docker run hello-world
```

### macOS - Instalar Docker Desktop

#### Opción 1: Descarga Directa
1. Accede a https://www.docker.com/products/docker-desktop
2. Descarga según tu procesador:
   - **Apple Silicon**: Versión ARM64
   - **Intel**: Versión x86_64
3. Abre el archivo `.dmg` y arrastra Docker a Applications

#### Opción 2: Usando Homebrew
```bash
brew install docker
brew install --cask docker
```

#### Verificar Instalación
```bash
docker --version
docker run hello-world
```

### Linux - Instalar Docker Engine

#### Ubuntu/Debian
```bash
# Actualizar índices de paquetes
sudo apt-get update

# Instalar dependencias
sudo apt-get install -y ca-certificates curl gnupg lsb-release

# Agregar repositorio oficial de Docker
sudo mkdir -p /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg

# Instalar Docker
sudo apt-get install -y docker-ce docker-ce-cli containerd.io

# Agregar usuario actual al grupo docker (opcional, para evitar sudo)
sudo usermod -aG docker $USER
newgrp docker
```

#### Verificar Instalación
```bash
docker --version
docker run hello-world
```

---

## 📁 Archivos de Ejecución

El proyecto incluye scripts automatizados para diferentes plataformas:

| Archivo | Plataforma | Uso | Ejecución |
|---------|-----------|-----|-----------|
| `run_devsforge_init.cmd` | Windows | **RECOMENDADO** - Resuelve errores de política automáticamente | `.\run_devsforge_init.cmd` |
| `run_devsforge.ps1` | Windows (PowerShell) | Ejecución directa | `.\run_devsforge.ps1` o `powershell -ExecutionPolicy RemoteSigned -File run_devsforge.ps1` |
| `run_devsforge.bat` | Windows (CMD) | Alternativa si PowerShell no funciona | `run_devsforge.bat` |
| `run_devsforge.sh` | Linux/macOS (Bash) | Bash script | `bash run_devsforge.sh` |

### Ubicación de los Scripts
```
devsforge/
├── run_devsforge_init.cmd   ← Inicializador Windows (recomendado)
├── run_devsforge.ps1        ← Script PowerShell (Windows)
├── run_devsforge.bat        ← Script CMD (Windows)
├── run_devsforge.sh         ← Script Bash (Linux/macOS)
├── docker/
│   └── Dockerfile
├── app/
├── assets/
├── code/
└── README.md
```

---

## 🚀 Uso del Script

### Windows - PowerShell (RECOMENDADO - Soluciona automáticamente el error de política)

#### Opción A: Usando el Inicializador (Más Fácil - Recomendado)
```powershell
# 1. Abre una terminal normal (NO admin)
# 2. Navega a la carpeta del proyecto
cd C:\ruta\del\proyecto\devsforge

# 3. Ejecuta el inicializador
.\run_devsforge_init.cmd
```

**Ventaja**: Resuelve automáticamente el error de política de ejecución. ✅

#### Opción B: Ejecutar PowerShell Directamente (Si Opción A no funciona)
```powershell
# 1. Abre una terminal normal (NO admin)
# 2. Navega a la carpeta del proyecto
cd C:\ruta\del\proyecto\devsforge

# 3. Ejecuta el script con política ajustada
powershell -NoProfile -ExecutionPolicy RemoteSigned -File run_devsforge.ps1
```

**Nota**: Si aún obtienes errores de política, ve a "Solución de Problemas" → "Error de Política de Ejecución"

### Windows - CMD (MS-DOS)

#### Paso 1: Abrir CMD
1. Presiona `Win + R`
2. Escribe `cmd` y presiona Enter
3. O busca "CMD" en el menú Inicio

#### Paso 2: Navegar a la Carpeta del Proyecto
```cmd
cd C:\ruta\del\proyecto\devsforge
```

#### Paso 3: Ejecutar el Script
```cmd
run_devsforge.bat
```

#### Paso 4: Esperar a que Finalice
El script ejecuta todos los pasos automáticamente y mostrará colores para facilitar la lectura.

---

### Linux / macOS - Bash

#### Paso 1: Abrir Terminal
- **Linux**: Presiona `Ctrl + Alt + T`
- **macOS**: `Cmd + Space`, busca "Terminal"

#### Paso 2: Navegar a la Carpeta del Proyecto
```bash
cd ~/ruta/del/proyecto/devsforge
```

#### Paso 3: Dar Permisos de Ejecución (primera vez)
```bash
chmod +x run_devsforge.sh
```

#### Paso 4: Ejecutar el Script
```bash
./run_devsforge.sh
```
O si no dio permisos:
```bash
bash run_devsforge.sh
```

#### Paso 5: Esperar a que Finalice
El script ejecuta automáticamente todos los pasos requeridos.

---

## ⚙️ Configuración

### Personalizar Rutas y Puertos

Si necesitas cambiar la ruta de la carpeta compartida, el puerto o el nombre del contenedor, abre el archivo correspondiente y modifica las variables al inicio:

#### PowerShell - `run_devsforge.ps1`
```powershell
# ⚙️  CONFIGURACIÓN - Modificar estas variables según sea necesario
$CONTAINER_NAME = "devsforge-container"
$IMAGE_NAME = "devsforge-apache"
$DOCKER_PORT = "8090"           # Puerto en tu máquina
$HOST_PORT = "80"               # Puerto en el contenedor
$SHARED_FOLDER = "C:\devsforge\code"  # ← Cambiar esta ruta si es necesario
$CONTAINER_PATH = "/var/www/html/devsforge/code"
```

#### CMD - `run_devsforge.bat`
```batch
REM ⚙️  CONFIGURACIÓN
set CONTAINER_NAME=devsforge-container
set IMAGE_NAME=devsforge-apache
set DOCKER_PORT=8090
set HOST_PORT=80
set SHARED_FOLDER=C:\devsforge\code    REM ← Cambiar esta ruta si es necesario
set CONTAINER_PATH=/var/www/html/devsforge/code
```

#### Bash - `run_devsforge.sh`
```bash
# ⚙️  CONFIGURACIÓN
CONTAINER_NAME="devsforge-container"
IMAGE_NAME="devsforge-apache"
DOCKER_PORT="8090"
HOST_PORT="80"
SHARED_FOLDER="$HOME/devsforge/code"  # ← Cambiar esta ruta si es necesario
CONTAINER_PATH="/var/www/html/devsforge/code"
```

### Ejemplo: Cambiar Puerto a 3000
Abre el archivo correspondiente y cambia:
```powershell
$DOCKER_PORT = "3000"
```

Luego accede a: `http://localhost:3000/devsforge`

---

## 🌐 Acceso a la Aplicación

### URL por Defecto
```
http://localhost:8090/devsforge
```

### Después de Ejecutar el Script

1. **Espera 30-60 segundos** a que el contenedor se inicie completamente
2. Abre tu navegador favorito
3. Navega a: `http://localhost:8090/devsforge`

### Si la Página no Carga

1. Verifica que el contenedor esté corriendo:
   ```powershell
   docker ps
   ```

2. Revisa los logs del contenedor:
   ```powershell
   docker logs devsforge-container
   ```

3. Reinicia el contenedor:
   ```powershell
   docker restart devsforge-container
   ```

---

## 🛠️ Comandos Útiles

### Ver Estado del Contenedor
```powershell
docker ps                           # Ver contenedores activos
docker ps -a                        # Ver todos los contenedores
docker ps -a --filter "name=devsforge"  # Filtrar por nombre
```

### Ver Logs del Contenedor
```powershell
docker logs devsforge-container           # Ver todos los logs
docker logs -f devsforge-container        # Ver logs en tiempo real
docker logs -f --tail 100 devsforge-container  # Últimas 100 líneas
```

### Gestionar el Contenedor
```powershell
docker stop devsforge-container      # Detener
docker start devsforge-container     # Iniciar
docker restart devsforge-container   # Reiniciar
docker pause devsforge-container     # Pausar
docker unpause devsforge-container   # Reanudar
```

### Eliminar Contenedor e Imagen
```powershell
# Solo eliminar contenedor
docker stop devsforge-container
docker rm devsforge-container

# Eliminar imagen
docker rmi devsforge-apache

# Limpiar todo (contenedores, imágenes, volúmenes sin usar)
docker system prune -a --volumes
```

### Acceder al Contenedor
```powershell
# Entrar a la terminal del contenedor
docker exec -it devsforge-container bash

# Ejecutar comandos en el contenedor
docker exec devsforge-container php -v
docker exec devsforge-container python3 --version
docker exec devsforge-container java -version
```

### Verificar Versiones Instaladas
```powershell
docker exec devsforge-container php -v            # PHP
docker exec devsforge-container python3 --version # Python
docker exec devsforge-container java -version     # Java
docker exec devsforge-container rustc --version   # Rust
docker exec devsforge-container cargo --version   # Cargo
docker exec devsforge-container pip list | grep xdevs  # xdevs.py
docker exec devsforge-container ls -la /opt/xdevs.rs  # xdevs.rs
```

---

## 📊 Proceso Step-by-Step

### Cuando ejecutas el script, ocurre esto:

```
1. VERIFICACIÓN
   ✓ Docker instalado y accesible
   ✓ Ubicación del proyecto identificada

2. CONSTRUCCIÓN DE IMAGEN (5-10 minutos)
   ✓ Descarga Ubuntu 22.04
   ✓ Instala Apache 2
   ✓ Instala PHP + extensiones
   ✓ Instala Java
   ✓ Instala Python 3
   ✓ Instala Rust (rustup) y Cargo
   ✓ Instala xdevs.py
   ✓ Instala xdevs.rs
   ✓ Configura volumen compartido
   
3. PREPARACIÓN DE CARPETAS
   ✓ Elimina carpeta antigua (si existe)
   ✓ Crea carpeta nueva vacía
   
4. INICIO DEL CONTENEDOR
   ✓ Ejecuta contenedor en background
   ✓ Mapea puerto 8090 → 80
   ✓ Monta volumen compartido
   
5. VERIFICACIÓN FINAL
   ✓ Verifica que el contenedor está corriendo
   ✓ Muestra información de acceso
```

---

## 🐛 Solución de Problemas

### Error de Política de Ejecución (PowerShell)

**Error**:
```
No se puede cargar el archivo [...] porque la ejecución de scripts está deshabilitada
```

**Soluciones** (en orden de recomendación):

#### ✅ Opción 1: Usar el Inicializador (RECOMENDADO)
```cmd
.\run_devsforge_init.cmd
```
Esto ejecuta PowerShell con la política correcta automáticamente.

#### ✅ Opción 2: Ejecutar con Política en Línea de Comandos
```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File run_devsforge.ps1
```

#### ✅ Opción 3: Cambiar Política Permanentemente (Si otras opciones no funcionan)
1. Abre PowerShell como **Administrador**
2. Ejecuta:
   ```powershell
   Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser -Force
   ```
3. Escribe `Y` o presiona Enter cuando se solicite confirmación
4. Cierra PowerShell completamente
5. Abre una nueva ventana de PowerShell (sin admin)
6. Intenta nuevamente:
   ```powershell
   .\run_devsforge.ps1
   ```

**Explicación**:
- `Restricted`: No permite ejecutar scripts (política por defecto)
- `RemoteSigned`: Permite ejecutar scripts locales
- `CurrentUser`: Solo aplica a tu usuario, no a todo el sistema
- `-Force`: Sin confirmación

### Error: "Docker no está instalado"
**Solución**:
1. Descarga Docker Desktop desde https://www.docker.com/products/docker-desktop
2. Instala y reinicia tu computadora
3. Ejecuta de nuevo el script

### Error: "El puerto 8090 ya está en uso"
**Solución**:
1. Cambia el puerto en el script (ej: 3000, 5000, etc.)
2. O detén el contenedor anterior:
   ```powershell
   docker stop devsforge-container
   docker rm devsforge-container
   ```

### Error: "Política de ejecución" (PowerShell en Windows)
**Solución**:
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

### El navegador no accede a `http://localhost:8090/devsforge`
**Soluciones**:
1. Espera 60 segundos después de ejecutar el script
2. Verifica que Docker esté corriendo: `docker ps`
3. Revisa los logs: `docker logs devsforge-container`
4. Prueba con: `http://localhost:8090` (sin `/devsforge`)
5. Reinicia el contenedor: `docker restart devsforge-container`

### La carpeta `code` no se sincroniza
**Solución**:
```powershell
# Verifica que el volumen está montado correctamente
docker inspect devsforge-container | findstr -A 5 "Mounts"

# Si no aparece, elimina y vuelve a crear el contenedor
docker stop devsforge-container
docker rm devsforge-container
# Ejecuta nuevamente el script
```

### "Error: Cannot connect to Docker daemon"
**Solución**:
1. Abre Docker Desktop (debe estar corriendo)
2. Espera a que se inicialice completamente
3. Ejecuta de nuevo el script

### Los archivos no aparecen en la carpeta compartida
**Solución**:
1. Verifica la ruta en el script (variable `$SHARED_FOLDER`)
2. Verifica permisos de la carpeta
3. En Linux/macOS, asegúrate que la carpeta exista:
   ```bash
   mkdir -p $HOME/devsforge/code
   ```

---

## 📦 Contenido de la Imagen Docker

La imagen incluye:

- **Sistema Operativo**: Ubuntu 22.04 LTS
- **Servidor Web**: Apache 2.4 con mod_rewrite activado
- **PHP**: Versión reciente con extensiones:
  - php-cli
  - php-mbstring
  - php-xml
  - libapache2-mod-php
- **Java**: OpenJDK (default-jdk) + Maven
- **xDEVS para Java**: Framework DEVS para Java
  - ✅ **INCLUIDO en el repositorio**: `bin/xdevs.jar`
  - Repositorio: https://github.com/iscar-ucm/xdevs
  - El JAR se copia automáticamente durante el build de Docker
  - Ver `bin/README_ES.md` para más detalles
- **Python 3**: Con pip instalado
- **xdevs.py**: Framework DEVS para Python desde GitHub
- **Rust**: Última versión estable con Cargo (rustup)
- **xdevs.rs**: Framework DEVS para Rust clonado desde GitHub (/opt/xdevs.rs)
- **Herramientas de compilación**: build-essential, pkg-config, libssl-dev
- **Herramientas**: git, curl, wget, unzip
- **Zona horaria**: America/Lima

---

## 📁 Estructura del Proyecto

```
devsforge/
├── README.md                    ← Estás aquí
├── run_devsforge.ps1            ← Script PowerShell (Windows)
├── run_devsforge.bat            ← Script CMD (Windows)
├── run_devsforge.sh             ← Script Bash (Linux/macOS)
├── config.php                   ← Configuración
├── errors.php                   ← Manejo de errores
├── index.php                    ← Punto de entrada
│
├── app/                         ← Aplicación
│   ├── help_about_modeling.php
│   ├── help_about_simulation.php
│   ├── modeling_structure.php
│   ├── run_simulation.php
│   └── ...
│
├── assets/                      ← Recursos estáticos
│   ├── css/
│   ├── img/
│   ├── js/
│
├── bin/                         ← Binarios (xdevs.jar)
│   └── README.md
│   └── fonts/
│
├── code/                        ← VOLUMEN COMPARTIDO
│   ├── Generator.java
│   ├── generator.py
│   ├── src/                     ← Archivos Rust
│   │   ├── generator.rs
│   │   ├── processor.rs
│   │   └── transducer.rs
│   ├── processor.py
│   ├── transducer.py
│   └── ...
│
├── docker/                      ← Configuración Docker
│   ├── Dockerfile
│   └── Dockerfile.md
│
├── layout/                      ← Diseño
│   └── ...
│
├── lib/                         ← Librerías
│   └── Router.php
│
├── .gitignore                   ← Git
└── ...
```

---

## 🔄 Flujo de Trabajo Recomendado

### Primera Ejecución
```powershell
# 1. Abre PowerShell/CMD en la carpeta del proyecto
cd C:\ruta\del\proyecto\devsforge

# 2. Ejecuta el script
.\run_devsforge.ps1

# 3. Espera 5-10 minutos (construcción de imagen)
# 4. Espera 30-60 segundos más (inicio del contenedor)
# 5. Abre http://localhost:8090/devsforge
```

### Uso Posterior
```powershell
# Si necesitas reiniciar el contenedor
docker restart devsforge-container

# Si necesitas ver los logs
docker logs -f devsforge-container

# Para parar
docker stop devsforge-container

# Para volver a iniciar
docker start devsforge-container
```

---

## 📞 Soporte y Recursos

### Proyecto
- **Repositorio GitHub**: https://github.com/iscar-ucm/devsforge
- **Issues**: https://github.com/iscar-ucm/devsforge/issues
- **Discussions**: https://github.com/iscar-ucm/devsforge/discussions

### Documentación Oficial
- **Docker**: https://docs.docker.com/
- **Docker Compose**: https://docs.docker.com/compose/
- **Apache**: https://httpd.apache.org/docs/
- **PHP**: https://www.php.net/docs.php

### Comunidad
- Docker Community: https://community.docker.com/
- Stack Overflow: https://stackoverflow.com/questions/tagged/docker

---

## 📝 Notas Importantes

1. **Puerto 8090**: La aplicación usa el puerto 8090 por defecto (configurable)
2. **Primera construcción**: Puede tardar 5-10 minutos en la primera ejecución
3. **Sincronización**: La carpeta `code` se sincroniza en tiempo real con el contenedor
4. **Archivos iniciales**: Se copian automáticamente en la primera ejecución
5. **Docker debe estar corriendo**: Asegúrate que Docker Desktop está activo
6. **WSL 2 (Windows)**: Se recomienda usar WSL 2 en lugar de Hyper-V para mejor rendimiento
7. **Permisos**: En Linux/macOS, podrías necesitar permisos de ejecución para el script

---

## ✅ Checklist de Verificación

Antes de reportar problemas, verifica:

- [ ] Docker está instalado: `docker --version`
- [ ] Docker está corriendo (Docker Desktop abierto)
- [ ] Puerto 8090 no está en uso: `netstat -ano | findstr :8090`
- [ ] Proyecto clonado/descargado correctamente
- [ ] Scripts tienen permisos de ejecución (Linux/macOS)
- [ ] Suficiente espacio en disco (10 GB mínimo)
- [ ] Conexión a internet activa (para descargar la imagen)

---

## 📄 Historial de Cambios

| Versión | Fecha | Cambios |
|---------|-------|---------|
| 1.0 | 2025-11-30 | Versión inicial con scripts automatizados |

---

## 🤝 Contribuir

Las contribuciones son bienvenidas. Para contribuir:

1. Fork el repositorio: https://github.com/iscar-ucm/devsforge/fork
2. Crea una rama para tu feature (`git checkout -b feature/AmazingFeature`)
3. Commit tus cambios (`git commit -m 'Add some AmazingFeature'`)
4. Push a la rama (`git push origin feature/AmazingFeature`)
5. Abre un Pull Request

Para más detalles, consulta el repositorio: https://github.com/iscar-ucm/devsforge

---

**Última actualización**: 30 de noviembre de 2025

Para reportar problemas o sugerencias, visita: https://github.com/iscar-ucm/devsforge/issues
