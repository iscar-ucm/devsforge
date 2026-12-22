# ==============================================================================
# Dockerfile - DevsForge AI Orchestrator Service
#
# Builds a lightweight Python 3.12 container running the FastAPI-based AI
# orchestrator. This service handles:
#   - Conversational extraction of DEVS project specs via LLM (Ollama)
#   - XML generation for DevsForge project files
#   - Source code generation for Java, Python, Rust, and Rust No-Std
#
# Used by: docker/docker-compose.yml (service: ai-orchestrator)
# Exposed port: 8100
# ==============================================================================

FROM python:3.12-slim

WORKDIR /app

# Install system dependencies (gcc needed for some Python packages)
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application source
COPY . .

EXPOSE 8100

# Run with uvicorn ASGI server
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8100"]
