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

# Install Rust and Cargo directly from precompiled binaries
# We avoid rustup for corporate environments with SSL certificate issues
RUN wget --no-check-certificate https://static.rust-lang.org/dist/rust-1.80.0-x86_64-unknown-linux-gnu.tar.gz && \
    tar -xzf rust-1.80.0-x86_64-unknown-linux-gnu.tar.gz && \
    cd rust-1.80.0-x86_64-unknown-linux-gnu && \
    ./install.sh && \
    cd .. && \
    rm -rf rust-1.80.0-x86_64-unknown-linux-gnu rust-1.80.0-x86_64-unknown-linux-gnu.tar.gz

# Configure PATH for Rust (cargo, rustc)
ENV PATH="/usr/local/bin:${PATH}"

# Configure Git and Cargo to not verify SSL (only for xdevs.rs installation)
RUN git config --global http.sslVerify false && \
    mkdir -p /root/.cargo && \
    cat > /root/.cargo/config.toml <<EOF
[http]
check-revoke = false

[net]
git-fetch-with-cli = true

[registries.crates-io]
protocol = "git"
EOF

# Create .curlrc file to disable SSL globally
RUN echo "insecure" > /root/.curlrc

# Environment variables to disable SSL verification in curl (used by cargo)
ENV CURL_CA_BUNDLE=""

# Install xdevs.rs from GitHub repository
# Cloned to be available as a dependency in Rust projects
# Supports Sequential and Real Time simulations:
#   - Sequential: Uses basic xdevs
#   - Real Time: Uses xdevs[rt] + tokio + tracing + tracing-subscriber
# NOTE: We do not compile during build to avoid SSL issues with crates.io
# Due to corporate SSL certificates, we cannot pre-download dependencies during build
# Dependencies will be downloaded on first execution (may take 3-5 minutes)
# Subsequent executions will be fast as dependencies are cached
RUN git clone https://github.com/iscar-ucm/xdevs.rs.git /opt/xdevs.rs

# Clean up insecure configurations after installation
RUN rm -f /root/.curlrc
ENV CURL_CA_BUNDLE=""

# Restore Git SSL configuration (security)
RUN git config --global --unset http.sslVerify

# Enable Apache mod_rewrite
RUN a2enmod rewrite

# Configure Apache to allow .htaccess
RUN sed -i '/<Directory \/var\/www\/>/,/<\/Directory>/ s/AllowOverride None/AllowOverride All/' /etc/apache2/apache2.conf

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

# Create initialization script that copies files if empty
RUN mkdir -p /init-scripts && \
    echo '#!/bin/bash\n\
# If code folder is empty, copy files from backup\n\
if [ ! "$(ls -A /var/www/html/devsforge/code)" ]; then\n\
    echo "Copying initial files to /var/www/html/devsforge/code..."\n\
    if [ -d /var/www/html/devsforge/code-backup ]; then\n\
        cp -r /var/www/html/devsforge/code-backup/* /var/www/html/devsforge/code/\n\
        chown -R www-data:www-data /var/www/html/devsforge/code\n\
        chmod -R 777 /var/www/html/devsforge/code\n\
        echo "Files copied successfully"\n\
    fi\n\
fi\n\
service apache2 start\n\
tail -f /var/log/apache2/access.log /var/log/apache2/error.log' > /init-scripts/start.sh && \
    chmod +x /init-scripts/start.sh

# Make a backup of original code files
RUN cp -r /var/www/html/devsforge/code /var/www/html/devsforge/code-backup && \
    chmod -R 777 /var/www/html/devsforge/code-backup

# Configure code folder as VOLUME to share with host machine
VOLUME ["/var/www/html/devsforge/code"]

# Give execution permissions for Java, Python and Rust to www-data user
RUN usermod -a -G root www-data

# Configure Rust for www-data (create cargo config with SSL handling)
# Use git protocol instead of sparse to leverage git SSL bypass
RUN rm -rf /var/www/.cargo && \
    mkdir -p /var/www/.cargo && \
    ln -s /root/.rustup /var/www/.rustup && \
    cat >> /var/www/.cargo/config.toml <<'EOF'
[http]
check-revoke = false

[net]
git-fetch-with-cli = true

[registries.crates-io]
protocol = "git"
EOF
RUN chown -R www-data:www-data /var/www/.cargo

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

# Expose port 80
EXPOSE 80

# Command to start Apache
CMD ["/init-scripts/start.sh"]