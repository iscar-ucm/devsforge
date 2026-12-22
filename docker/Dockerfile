# Use Ubuntu base image
FROM ubuntu:22.04

# Avoid interactive prompts during installation
ENV DEBIAN_FRONTEND=noninteractive

# Update system and install basic dependencies
RUN apt-get update && apt-get install -y \
    apache2 \
    php \
    libapache2-mod-php \
    php-cli \
    php-curl \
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

# NOTE: libssl-dev is required to compile Rust dependencies (tokio for Real Time simulations)

# Configure timezone
RUN ln -fs /usr/share/zoneinfo/America/Lima /etc/localtime && \
    dpkg-reconfigure --frontend noninteractive tzdata

# Install xdevs.py from repository
RUN pip3 install --upgrade pip setuptools wheel && \
    pip3 install git+https://github.com/iscar-ucm/xdevs.py.git

# Install xDEVS for Java from repository
# NOTE: The xdevs repository does not have pom.xml in the root
# The JAR must be provided manually in the bin/ folder
# Or download from a repository release
RUN mkdir -p /opt/xdevs-java

# ALTERNATIVE: Uncomment if the correct URL of the precompiled JAR is found
# RUN wget --no-check-certificate -O /opt/xdevs-java/xdevs.jar https://URL_OF_PRECOMPILED_JAR

# Update CA certificates to avoid SSL issues
RUN apt-get update && apt-get install -y ca-certificates wget && \
    update-ca-certificates && \
    rm -rf /var/lib/apt/lists/*

# ============================================================================
# ESP32-C3 Rust Development Environment
# Required for "Real Time ESP32-C3-DevKitC-RUST-1 WS2812" simulation type
# Also provides Rust for Sequential and Real Time simulations
# ============================================================================

# Install additional dependencies for ESP32 development
# cmake, ninja-build, python3-venv: required by esp-idf-sys to build ESP-IDF from source
# libudev-dev: required for USB device access (espflash)
# libfontconfig1-dev, pkg-config: required by the `plotters` crate to render chart text
RUN apt-get update && apt-get install -y \
    libudev-dev \
    cmake \
    ninja-build \
    python3-venv \
    pkg-config \
    libfontconfig1-dev \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Install rustup with nightly toolchain
RUN curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --default-toolchain nightly
ENV PATH="/root/.cargo/bin:${PATH}"

# Make /root readable so www-data can access .cargo/bin and .rustup via symlinks
RUN chmod 755 /root

# Install espup and the 'esp' toolchain (Espressif's patched Rust for ESP-IDF targets)
# Standard nightly has incompatibilities with ESP-IDF (e.g. SIGKILL undefined in libc for espidf)
# The 'esp' channel patches std to work correctly with ESP-IDF
# NOTE: Must NOT use --targets esp32c3 (RISC-V only doesn't install custom toolchain)
# Without --targets restriction, espup installs the full 'esp' toolchain with patched std
RUN cargo install espup
RUN espup install

# Also install stable toolchain for non-ESP Rust projects (Sequential, Real Time)
RUN rustup toolchain install stable

# Install the RISC-V targets and rust-src for stable (needed for Rust No-Std bare-metal):
# riscv32imc for the ESP32-C3, riscv32imac for the ESP32-C6. www-data cannot write the toolchain,
# so every target named in a generated rust-toolchain.toml must be installed here.
RUN rustup target add riscv32imc-unknown-none-elf riscv32imac-unknown-none-elf --toolchain stable && \
    rustup component add rust-src --toolchain stable

# Install espflash for flashing and monitoring
RUN cargo install espflash --version 3.2.0

# Install probe-rs-tools for bare-metal flashing (Rust No-Std via JTAG)
RUN cargo install probe-rs-tools

# Create probe-rs udev rules (suppresses warnings inside container)
RUN mkdir -p /etc/udev/rules.d && \
    echo '# probe-rs ESP32-C3/C6 built-in JTAG (USB-SERIAL-JTAG)\nSUBSYSTEM=="usb", ATTR{idVendor}=="303a", ATTR{idProduct}=="1001", MODE="0666", GROUP="plugdev"' > /etc/udev/rules.d/69-probe-rs.rules

# Install ldproxy (required for ESP-IDF linker)
RUN cargo install ldproxy

# ESP-IDF will be downloaded automatically by esp-idf-sys on first build
ENV ESP_IDF_TOOLS_INSTALL_DIR="global"

# ============================================================================

# Configure Git and Cargo to not verify SSL, and fetch the crates.io index sparsely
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

# Create .curlrc file to disable SSL globally
RUN echo "insecure" > /root/.curlrc

# Environment variables to disable SSL verification in curl (used by cargo)
ENV CURL_CA_BUNDLE=""

# Rust projects take xdevs from crates.io, so no framework clone is needed here.
# Dependencies are downloaded on first execution (may take 3-5 minutes) and are then
# kept in the cargo cache volumes, so later builds are fast.

# Clean up insecure configurations after installation
RUN rm -f /root/.curlrc
ENV CURL_CA_BUNDLE=""

# Restore Git SSL configuration (security)
RUN git config --global --unset http.sslVerify

# Enable Apache mod_rewrite; ServerName silences the AH00558 warning at start-up
RUN a2enmod rewrite && \
    echo "ServerName localhost" >> /etc/apache2/apache2.conf

# Configure Apache to allow .htaccess and pass Docker env vars to PHP
RUN sed -i '/<Directory \/var\/www\/>/,/<\/Directory>/ s/AllowOverride None/AllowOverride All/' /etc/apache2/apache2.conf && \
    echo 'PassEnv AI_SERVICE_URL DOCKER_CONTAINER ESP32_PORT CARGO_HOME RUSTUP_HOME HOME CARGO_REGISTRIES_CRATES_IO_PROTOCOL' >> /etc/apache2/apache2.conf

# Copy devsforge content to htdocs (omitting docker folder)
# Note: Build context must be the parent folder (devsforge)
COPY --chown=www-data:www-data app /var/www/html/devsforge/app
COPY --chown=www-data:www-data assets /var/www/html/devsforge/assets
COPY --chown=www-data:www-data layout /var/www/html/devsforge/layout
COPY --chown=www-data:www-data lib /var/www/html/devsforge/lib
COPY --chown=www-data:www-data code /var/www/html/devsforge/code
COPY --chown=www-data:www-data *.php /var/www/html/devsforge/
COPY --chown=www-data:www-data .htaccess /var/www/html/devsforge/.htaccess

# Create bin folder and copy files (documentation and xdevs.jar)
# NOTE: The xdevs.jar file must be in the bin/ folder before building the image
RUN mkdir -p /var/www/html/devsforge/bin
COPY --chown=www-data:www-data bin/ /var/www/html/devsforge/bin/

# Set correct permissions for the application
RUN chown -R www-data:www-data /var/www/html/devsforge && \
    chmod -R 755 /var/www/html/devsforge

# Give full permissions to code folder
RUN chown -R www-data:www-data /var/www/html/devsforge/code && \
    chmod -R 777 /var/www/html/devsforge/code

# Create initialization script that adds the missing example projects to the shared code folder
RUN mkdir -p /init-scripts && \
    echo '#!/bin/bash\n\
# Copy the example projects missing in the shared code folder (never overwrites user files)\n\
if [ -d /var/www/html/devsforge/code-backup ]; then\n\
    copied=$(cp -rnv /var/www/html/devsforge/code-backup/. /var/www/html/devsforge/code/ | wc -l)\n\
    if [ "$copied" -gt 0 ]; then\n\
        echo "Copied $copied missing example files to /var/www/html/devsforge/code"\n\
        chown -R www-data:www-data /var/www/html/devsforge/code\n\
        chmod -R 777 /var/www/html/devsforge/code\n\
    fi\n\
fi\n\
# Fix permissions for ESP32 builds (target dir may be owned by root from volume mount)\n\
find /var/www/html/devsforge/code -name "target" -type d -exec chown -R www-data:www-data {} + 2>/dev/null\n\
# Set serial port permissions for ESP32 flashing (if device exists)\n\
if [ -e /dev/ttyACM0 ]; then chmod 666 /dev/ttyACM0; fi\n\
if [ -e /dev/ttyUSB0 ]; then chmod 666 /dev/ttyUSB0; fi\n\
# Set permissions for USB JTAG (ESP32-C3/C6 built-in JTAG: 303a:1001)\n\
if [ -d /dev/bus/usb ]; then chmod -R 777 /dev/bus/usb; fi\n\
# usbipd attaches (and every chip reset re-enumerates) the board as a new root-only node: keep it\n\
# readable by www-data (probe-rs runs as www-data). There is no udev inside the container\n\
( while true; do chmod -R a+rw /dev/bus/usb 2>/dev/null; sleep 1; done ) &\n\
# Pass Docker environment variables to Apache\n\
echo "export AI_SERVICE_URL=${AI_SERVICE_URL}" >> /etc/apache2/envvars\n\
echo "export DOCKER_CONTAINER=${DOCKER_CONTAINER}" >> /etc/apache2/envvars\n\
echo "export ESP32_PORT=${ESP32_PORT}" >> /etc/apache2/envvars\n\
echo "export CARGO_HOME=${CARGO_HOME}" >> /etc/apache2/envvars\n\
echo "export RUSTUP_HOME=${RUSTUP_HOME}" >> /etc/apache2/envvars\n\
echo "export HOME=/var/www" >> /etc/apache2/envvars\n\
echo "export CARGO_REGISTRIES_CRATES_IO_PROTOCOL=${CARGO_REGISTRIES_CRATES_IO_PROTOCOL:-sparse}" >> /etc/apache2/envvars\n\
# Start Apache in foreground\n\
exec apachectl -D FOREGROUND' > /init-scripts/start.sh && \
    chmod +x /init-scripts/start.sh

# Make a backup of original code files
RUN cp -r /var/www/html/devsforge/code /var/www/html/devsforge/code-backup && \
    chmod -R 777 /var/www/html/devsforge/code-backup

# Configure code folder as VOLUME to share with host machine
VOLUME ["/var/www/html/devsforge/code"]

# Give execution permissions for Java, Python and Rust to www-data user
# Add to plugdev group for probe-rs USB JTAG access
RUN usermod -a -G root www-data && \
    groupadd -f plugdev && \
    usermod -a -G plugdev www-data

# Configure Rust for www-data (create cargo config with SSL handling)
# `sparse` fetches only the needed index metadata (~300 KB) instead of cloning the whole
# crates.io index (~620 MB). Tarballs already travel over cargo's HTTP stack, so this adds
# no new network surface. Override with CARGO_REGISTRIES_CRATES_IO_PROTOCOL=git if a proxy
# only allows the git transport.
# Copy cargo binaries to /usr/local/bin so they are always in PATH for all users
RUN cp /root/.cargo/bin/cargo /usr/local/bin/cargo && \
    cp /root/.cargo/bin/rustc /usr/local/bin/rustc && \
    cp /root/.cargo/bin/rustup /usr/local/bin/rustup && \
    cp /root/.cargo/bin/ldproxy /usr/local/bin/ldproxy && \
    cp /root/.cargo/bin/espflash /usr/local/bin/espflash && \
    cp /root/.cargo/bin/probe-rs /usr/local/bin/probe-rs
RUN rm -rf /var/www/.cargo && \
    mkdir -p /var/www/.cargo && \
    ln -s /root/.rustup /var/www/.rustup && \
    cat >> /var/www/.cargo/config.toml <<'EOF'
[http]
check-revoke = false

[net]
git-fetch-with-cli = true

[registries.crates-io]
protocol = "sparse"
EOF
RUN chown -R www-data:www-data /var/www/.cargo

# Pre-create the cache directories so the named volumes inherit www-data ownership.
# Without this they would be created empty and owned by root, and cargo could not write.
RUN mkdir -p /var/www/.cargo/registry /var/www/.cargo/git && \
    chown -R www-data:www-data /var/www/.cargo/registry /var/www/.cargo/git

# Create .espressif directory for ESP-IDF SDK downloads (used by esp-idf-sys at build time)
RUN mkdir -p /var/www/.espressif && \
    chown -R www-data:www-data /var/www/.espressif && \
    chmod -R 777 /var/www/.espressif

# Create .curlrc for www-data to disable SSL verification
RUN echo "insecure" > /var/www/.curlrc && \
    chown www-data:www-data /var/www/.curlrc

# Configure Git for www-data to not verify SSL (for runtime dependency downloads)
RUN cat > /var/www/.gitconfig <<EOF
[http]
	sslVerify = false
EOF
RUN chown www-data:www-data /var/www/.gitconfig

# Configure Rust PATH for www-data
ENV CARGO_HOME="/var/www/.cargo"
ENV RUSTUP_HOME="/var/www/.rustup"

# Configure environment variables to disable SSL verification for cargo/curl
ENV CARGO_HTTP_CHECK_REVOKE="false"

# ESP32 serial port (can be overridden with docker run -e ESP32_PORT=/dev/ttyUSB0)
ENV ESP32_PORT="/dev/ttyACM0"

# Expose port 80
EXPOSE 80

# Command to start Apache
CMD ["/init-scripts/start.sh"]