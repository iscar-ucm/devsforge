# 🐳 Docker - MXDEVS# Pasos para construir y ejecutar la imagen Docker

## 🏗️ Construir la Imagen Docker

### Paso 1: Navegar a la carpeta raíz del proyecto

Abre PowerShell y ejecuta:

```powershell
cd c:\..\mxdevs
```

### Paso 2: Construir la imagen

**Importante**: El build se ejecuta desde la carpeta raíz `mxdevs`, pero usando el Dockerfile de la carpeta `docker`:

```powershell
docker build -t mxdevs-apache -f docker/Dockerfile .
```

**Parámetros:**
- `-t mxdevs-apache`: Nombre de la imagen
- `-f docker/Dockerfile`: Ubicación del Dockerfile
- `.`: Contexto de build (carpeta actual = mxdevs)

**Nota**: La construcción puede tardar varios minutos la primera vez (descarga Ubuntu, instala Apache, PHP, Java, Python y xdevs.py).

---

## 🚀 Ejecutar el Contenedor

### Iniciar el contenedor

```powershell
docker run -d -p 8090:80 --name mxdevs-container mxdevs-apache
```

**Parámetros:**
- `-d`: Ejecuta en segundo plano (detached mode)
- `-p 8090:80`: Mapea el puerto 80 del contenedor al puerto 8090 de Windows
- `--name mxdevs-container`: Nombre del contenedor
- `mxdevs-apache`: Nombre de la imagen

---

## 🌐 Acceder a la Aplicación

Una vez que el contenedor esté en ejecución, abre tu navegador y accede a:

```
http://localhost:8090/mxdevs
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
docker logs mxdevs-container
```

### Ver logs en tiempo real
```powershell
docker logs -f mxdevs-container
```

### Detener el contenedor
```powershell
docker stop mxdevs-container
```

### Iniciar el contenedor detenido
```powershell
docker start mxdevs-container
```

### Reiniciar el contenedor
```powershell
docker restart mxdevs-container
```

### Eliminar el contenedor
```powershell
docker stop mxdevs-container
docker rm mxdevs-container
```

### Eliminar la imagen
```powershell
docker rmi mxdevs-apache
```

---

## 🔍 Depuración

### Entrar al contenedor (modo interactivo)
```powershell
docker exec -it mxdevs-container bash
```

### Verificar versiones instaladas
```powershell
# PHP
docker exec mxdevs-container php -v

# Python
docker exec mxdevs-container python3 --version

# Java
docker exec mxdevs-container java -version

# xdevs.py
docker exec mxdevs-container pip list | grep xdevs
```

### Ver archivos en el contenedor
```powershell
# Listar archivos en mxdevs
docker exec mxdevs-container ls -la /var/www/html/mxdevs

# Listar archivos en carpeta code
docker exec mxdevs-container ls -la /var/www/html/mxdevs/code
```

### Verificar permisos de la carpeta code
```powershell
docker exec mxdevs-container ls -la /var/www/html/mxdevs/code
```

### Ver estado de Apache
```powershell
docker exec mxdevs-container service apache2 status
```

---

## 🔄 Reconstruir Después de Cambios

Si modificas archivos del proyecto:

```powershell
# 1. Detener y eliminar el contenedor actual
docker stop mxdevs-container
docker rm mxdevs-container

# 2. Eliminar la imagen anterior (opcional)
docker rmi mxdevs-apache

# 3. Reconstruir la imagen desde la carpeta raíz del proyecto
cd c:\xampp\htdocs\mxdevs
docker build -t mxdevs-apache -f docker/Dockerfile .

# 4. Ejecutar el nuevo contenedor
docker run -d -p 8090:80 --name mxdevs-container mxdevs-apache
```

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
- **Java**: OpenJDK (default-jdk)
- **Python 3**: Con pip
- **xdevs.py**: Framework instalado desde GitHub
- **Herramientas**: git, curl, wget, unzip

---

## 📁 Carpetas y Permisos

### Estructura en el contenedor:
```
/var/www/html/mxdevs/
├── app/
├── assets/
├── code/           # Permisos 777 (lectura, escritura, ejecución)
├── layout/
├── lib/
└── *.php
```

### Permisos especiales:
- **Carpeta `code`**: Permisos completos (777) para:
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
docker logs mxdevs-container

# Verificar que el puerto 8090 no esté en uso
netstat -ano | findstr :8090
```

### No puedo acceder a http://localhost:8090/mxdevs
1. Verifica que el contenedor esté corriendo: `docker ps`
2. Verifica los logs: `docker logs mxdevs-container`
3. Intenta acceder solo a: `http://localhost:8090`
4. Reinicia el contenedor: `docker restart mxdevs-container`

### Errores de permisos en carpeta code
```powershell
# Ajustar permisos manualmente
docker exec mxdevs-container chmod -R 777 /var/www/html/mxdevs/code
docker exec mxdevs-container chown -R www-data:www-data /var/www/html/mxdevs/code
```

### Apache no responde
```powershell
# Reiniciar Apache dentro del contenedor
docker exec mxdevs-container service apache2 restart
```

---

## 🧹 Limpieza Completa

Para limpiar todo y empezar de cero:

```powershell
# Detener y eliminar contenedor
docker stop mxdevs-container
docker rm mxdevs-container

# Eliminar imagen
docker rmi mxdevs-apache

# Limpiar sistema Docker (opcional)
docker system prune -a
```

---

## 📝 Notas Importantes

1. **Puerto**: La aplicación se ejecuta en `http://localhost:8090/mxdevs` (no 8080)
2. **Persistencia**: Los archivos en la carpeta `code` se perderán al eliminar el contenedor. Para persistencia, usa volúmenes Docker.
3. **Carpeta docker**: Esta carpeta NO se copia al contenedor, evitando duplicación innecesaria.
4. **Actualizaciones**: Cada vez que reconstruyas la imagen, se instalará la última versión de xdevs.py desde GitHub.

---

## 💾 Usar Volumen para Persistencia (Opcional)

Si quieres que los archivos en `code` persistan:

```powershell
# Crear volumen
docker volume create mxdevs-code

# Ejecutar con volumen montado
docker run -d -p 8090:80 --name mxdevs-container -v mxdevs-code:/var/www/html/mxdevs/code mxdevs-apache

# Ver datos del volumen
docker volume inspect mxdevs-code
```

---

## ℹ️ Información Adicional

- **Zona horaria**: America/Lima (configurable en Dockerfile)
- **Usuario web**: www-data
- **Logs de Apache**: `/var/log/apache2/access.log` y `/var/log/apache2/error.log`
- **mod_rewrite**: Habilitado para .htaccess

---

Para más información sobre Docker, visita: https://docs.docker.com/
