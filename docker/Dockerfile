# Usar imagen base de Ubuntu
FROM ubuntu:22.04

# Evitar preguntas interactivas durante la instalación
ENV DEBIAN_FRONTEND=noninteractive

# Actualizar sistema e instalar dependencias básicas
RUN apt-get update && apt-get install -y \
    apache2 \
    php \
    libapache2-mod-php \
    php-cli \
    php-mbstring \
    php-xml \
    default-jdk \
    python3 \
    python3-pip \
    git \
    curl \
    wget \
    unzip \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Configurar zona horaria
RUN ln -fs /usr/share/zoneinfo/America/Lima /etc/localtime && \
    dpkg-reconfigure --frontend noninteractive tzdata

# Instalar xdevs.py desde el repositorio
RUN pip3 install --upgrade pip setuptools wheel && \
    pip3 install git+https://github.com/iscar-ucm/xdevs.py.git

# Habilitar mod_rewrite de Apache
RUN a2enmod rewrite

# Configurar Apache para permitir .htaccess
RUN sed -i '/<Directory \/var\/www\/>/,/<\/Directory>/ s/AllowOverride None/AllowOverride All/' /etc/apache2/apache2.conf

# Copiar el contenido de mxdevs a htdocs (omitiendo la carpeta docker)
# Nota: El contexto de build debe ser la carpeta padre (mxdevs)
COPY --chown=www-data:www-data app /var/www/html/mxdevs/app
COPY --chown=www-data:www-data assets /var/www/html/mxdevs/assets
COPY --chown=www-data:www-data layout /var/www/html/mxdevs/layout
COPY --chown=www-data:www-data lib /var/www/html/mxdevs/lib
COPY --chown=www-data:www-data code /var/www/html/mxdevs/code
COPY --chown=www-data:www-data *.php /var/www/html/mxdevs/
COPY --chown=www-data:www-data .htaccess /var/www/html/mxdevs/.htaccess

# Dar permisos correctos para la aplicación
RUN chown -R www-data:www-data /var/www/html/mxdevs && \
    chmod -R 755 /var/www/html/mxdevs

# Crear carpeta code si no existe y dar permisos completos
RUN mkdir -p /var/www/html/mxdevs/code && \
    chown -R www-data:www-data /var/www/html/mxdevs/code && \
    chmod -R 777 /var/www/html/mxdevs/code

# Dar permisos de ejecución para Java y Python al usuario www-data
RUN usermod -a -G root www-data

# Exponer el puerto 80
EXPOSE 80

# Crear script de inicio
RUN echo '#!/bin/bash\n\
service apache2 start\n\
tail -f /var/log/apache2/access.log /var/log/apache2/error.log' > /start.sh && \
    chmod +x /start.sh

# Comando para iniciar Apache
CMD ["/start.sh"]