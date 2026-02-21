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
    maven \
    python3 \
    python3-pip \
    git \
    curl \
    wget \
    unzip \
    build-essential \
    pkg-config \
    libssl-dev \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Configurar zona horaria
RUN ln -fs /usr/share/zoneinfo/America/Lima /etc/localtime && \
    dpkg-reconfigure --frontend noninteractive tzdata

# Instalar xdevs.py desde el repositorio
RUN pip3 install --upgrade pip setuptools wheel && \
    pip3 install git+https://github.com/iscar-ucm/xdevs.py.git

# Instalar xDEVS para Java desde el repositorio
# Clonar, compilar con Maven y copiar el JAR a /opt/xdevs-java
RUN git clone https://github.com/iscar-ucm/xdevs.git /tmp/xdevs-java && \
    cd /tmp/xdevs-java && \
    mvn clean package -DskipTests && \
    mkdir -p /opt/xdevs-java && \
    find target -name "xdevs*.jar" -not -name "*-sources.jar" -not -name "*-javadoc.jar" -exec cp {} /opt/xdevs-java/xdevs.jar \; && \
    cd / && \
    rm -rf /tmp/xdevs-java

# Actualizar certificados CA para evitar problemas con SSL
RUN apt-get update && apt-get install -y ca-certificates wget && \
    update-ca-certificates && \
    rm -rf /var/lib/apt/lists/*

# Instalar Rust y Cargo directamente desde binarios precompilados
# Evitamos rustup para ambientes corporativos con problemas de certificados SSL
RUN wget --no-check-certificate https://static.rust-lang.org/dist/rust-1.80.0-x86_64-unknown-linux-gnu.tar.gz && \
    tar -xzf rust-1.80.0-x86_64-unknown-linux-gnu.tar.gz && \
    cd rust-1.80.0-x86_64-unknown-linux-gnu && \
    ./install.sh && \
    cd .. && \
    rm -rf rust-1.80.0-x86_64-unknown-linux-gnu rust-1.80.0-x86_64-unknown-linux-gnu.tar.gz

# Configurar PATH para Rust (cargo, rustc)
ENV PATH="/usr/local/bin:${PATH}"

# Configurar Git y Cargo para no verificar SSL (solo para instalación de xdevs.rs)
RUN git config --global http.sslVerify false && \
    mkdir -p /root/.cargo && \
    cat > /root/.cargo/config.toml <<EOF
[http]
check-revoke = false

[net]
git-fetch-with-cli = true

[registries.crates-io]
protocol = "sparse"
EOF

# Crear archivo .curlrc para deshabilitar SSL globalmente
RUN echo "insecure" > /root/.curlrc

# Variables de entorno para deshabilitar verificación SSL en curl (usado por cargo)
ENV CURL_CA_BUNDLE=""

# Instalar xdevs.rs desde el repositorio de GitHub
# Se clona para que esté disponible como dependencia en proyectos Rust
# NOTA: No compilamos durante el build para evitar problemas SSL con crates.io
# La compilación ocurrirá automáticamente en la primera ejecución (cargo run)
RUN git clone https://github.com/iscar-ucm/xdevs.rs.git /opt/xdevs.rs

# Limpiar configuraciones inseguras después de la instalación
RUN rm -f /root/.curlrc
ENV CURL_CA_BUNDLE=""

# Restaurar configuración de Git SSL (seguridad)
RUN git config --global --unset http.sslVerify

# Habilitar mod_rewrite de Apache
RUN a2enmod rewrite

# Configurar Apache para permitir .htaccess
RUN sed -i '/<Directory \/var\/www\/>/,/<\/Directory>/ s/AllowOverride None/AllowOverride All/' /etc/apache2/apache2.conf

# Copiar el contenido de devsforge a htdocs (omitiendo la carpeta docker)
# Nota: El contexto de build debe ser la carpeta padre (devsforge)
COPY --chown=www-data:www-data app /var/www/html/devsforge/app
COPY --chown=www-data:www-data assets /var/www/html/devsforge/assets
COPY --chown=www-data:www-data layout /var/www/html/devsforge/layout
COPY --chown=www-data:www-data lib /var/www/html/devsforge/lib
COPY --chown=www-data:www-data code /var/www/html/devsforge/code
COPY --chown=www-data:www-data *.php /var/www/html/devsforge/
COPY --chown=www-data:www-data .htaccess /var/www/html/devsforge/.htaccess

# Crear carpeta bin y copiar el JAR de xDEVS
RUN mkdir -p /var/www/html/devsforge/bin && \
    cp /opt/xdevs-java/xdevs.jar /var/www/html/devsforge/bin/xdevs.jar && \
    chown www-data:www-data /var/www/html/devsforge/bin/xdevs.jar && \
    chmod 644 /var/www/html/devsforge/bin/xdevs.jar

# Dar permisos correctos para la aplicación
RUN chown -R www-data:www-data /var/www/html/devsforge && \
    chmod -R 755 /var/www/html/devsforge

# Dar permisos completos a la carpeta code
RUN chown -R www-data:www-data /var/www/html/devsforge/code && \
    chmod -R 777 /var/www/html/devsforge/code

# Crear script de inicialización que copia archivos si están vacíos
RUN mkdir -p /init-scripts && \
    echo '#!/bin/bash\n\
# Si la carpeta code está vacía, copiar archivos desde el backup\n\
if [ ! "$(ls -A /var/www/html/devsforge/code)" ]; then\n\
    echo "Copiando archivos iniciales a /var/www/html/devsforge/code..."\n\
    if [ -d /var/www/html/devsforge/code-backup ]; then\n\
        cp -r /var/www/html/devsforge/code-backup/* /var/www/html/devsforge/code/\n\
        chown -R www-data:www-data /var/www/html/devsforge/code\n\
        chmod -R 777 /var/www/html/devsforge/code\n\
        echo "Archivos copiados exitosamente"\n\
    fi\n\
fi\n\
service apache2 start\n\
tail -f /var/log/apache2/access.log /var/log/apache2/error.log' > /init-scripts/start.sh && \
    chmod +x /init-scripts/start.sh

# Hacer una copia de seguridad de los archivos originales de code
RUN cp -r /var/www/html/devsforge/code /var/www/html/devsforge/code-backup && \
    chmod -R 777 /var/www/html/devsforge/code-backup

# Configurar la carpeta code como VOLUME para compartir con la máquina base
VOLUME ["/var/www/html/devsforge/code"]

# Dar permisos de ejecución para Java, Python y Rust al usuario www-data
RUN usermod -a -G root www-data

# Configurar Rust para www-data (copiar cargo desde root)
RUN mkdir -p /var/www/.cargo && \
    cp -r /root/.cargo/* /var/www/.cargo/ && \
    chown -R www-data:www-data /var/www/.cargo && \
    ln -s /root/.rustup /var/www/.rustup

# Configurar PATH de Rust para www-data
ENV CARGO_HOME="/var/www/.cargo"
ENV RUSTUP_HOME="/var/www/.rustup"

# Exponer el puerto 80
EXPOSE 80

# Comando para iniciar Apache
CMD ["/init-scripts/start.sh"]