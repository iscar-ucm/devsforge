"""
Configuration module for the DevsForge AI Orchestrator service.

All settings are loaded from environment variables with sensible defaults.
When running inside Docker Compose (via run_devsforge* scripts), these are
set in docker/docker-compose.yml under the ai-orchestrator service.

Environment Variables:
    OLLAMA_BASE_URL:    Base URL of the Ollama API server.
    OLLAMA_MODEL:       Name of the LLM model to use (must be pulled first).
    OLLAMA_TIMEOUT:     Request timeout in seconds for LLM calls.
    AI_SERVICE_HOST:    Host address to bind the FastAPI server.
    AI_SERVICE_PORT:    Port to bind the FastAPI server.
    CODE_OUTPUT_PATH:   Directory where generated project files are written.
                        Mapped via Docker volume to devsforge/code on host.
"""
import os

# --- Ollama LLM Configuration ---
# Default: localhost for local development. Docker Compose overrides to "http://ollama:11434".
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
# Model name must match one pulled in Ollama. Recommended options:
#   qwen3:8b    - Default: fits fully in an 8GB GPU, same JSON quality in tests, ~5x faster
#   qwen3:14b   - Slightly higher quality, needs 16GB RAM (only ~55% on an 8GB GPU)
#   llama3.1:8b - Good alternative, strong reasoning (10GB)
#   gemma2:9b   - Google model, good code generation (10GB)
#   deepseek-coder-v2:16b - Excellent code quality (14GB)
# See README.md "AI Model Alternatives" section for full comparison.
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen3:8b")

# Vision-capable model for image analysis (IBD/STM diagrams).
# Used when user attaches images. Recommended options:
#   gemma4:12b          - Default: best diagram reading in tests, 8GB (needs Ollama with Gemma 4)
#   qwen2.5vl:7b        - Faster to load, less accurate on connections (6GB)
#   llama3.2-vision:11b - Needs an Ollama build with 'mllama' support (fails to load in 0.40.x)
#   llava:13b           - Good vision + reasoning (10GB)
#   llava:7b            - Lighter vision model (5GB)
#   minicpm-v:8b        - Compact multimodal (6GB)
#   qwen2.5-vl:7b      - Qwen vision-language (6GB)
# See README.md "Vision Models" section for full comparison.
OLLAMA_VISION_MODEL = os.getenv("OLLAMA_VISION_MODEL", "gemma4:12b")
# Timeout increased for multi-pass vision analysis (IBD pass1 + pass2 + STMs)
# 900 s: a 14b model on CPU needs several minutes per extraction
OLLAMA_TIMEOUT = int(os.getenv("OLLAMA_TIMEOUT", "900"))

# --- FastAPI Service Settings ---
HOST = os.getenv("AI_SERVICE_HOST", "0.0.0.0")
PORT = int(os.getenv("AI_SERVICE_PORT", "8100"))

# --- File Output Path ---
# Docker: maps to /app/code (shared volume). Local: auto-detects ../code relative to this file.
_default_code_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "code")
CODE_OUTPUT_PATH = os.getenv("CODE_OUTPUT_PATH", os.path.normpath(_default_code_path))
