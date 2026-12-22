"""
Async HTTP client for the Ollama LLM API.

Provides both low-level /api/generate and /api/chat endpoints, each with
a plain-text and a JSON-structured variant. All functions are async and
use httpx for non-blocking HTTP calls.

Usage:
    from llm_client import generate, generate_json, chat, chat_json

    text = await generate("Describe DEVS formalism", system="You are a DEVS expert")
    data = await generate_json("Extract project as JSON", system="...")
"""
from __future__ import annotations
import json
import logging
import httpx
from config import OLLAMA_BASE_URL, OLLAMA_MODEL, OLLAMA_TIMEOUT

logger = logging.getLogger("devsforge.llm")


async def generate(prompt: str, system: str = "", model: str | None = None) -> str:
    """Generate a plain-text response from Ollama using the /api/generate endpoint.

    Args:
        prompt: The user prompt to send to the model.
        system: Optional system prompt to set model behavior.
        model: Override the default model. Uses OLLAMA_MODEL if None.

    Returns:
        The generated text response from the LLM.

    Raises:
        httpx.HTTPStatusError: If Ollama returns a non-2xx status code.
    """
    model = model or OLLAMA_MODEL
    payload = {
        "model": model,
        "prompt": prompt,
        "stream": False,
        "think": False,
        "options": {"temperature": 0.3, "num_predict": 4096},
    }
    if system:
        payload["system"] = system

    async with httpx.AsyncClient(timeout=OLLAMA_TIMEOUT) as client:
        resp = await client.post(f"{OLLAMA_BASE_URL}/api/generate", json=payload)
        if resp.status_code == 400 and "think" in resp.text:
            # Model without thinking support rejects the flag
            payload.pop("think")
            resp = await client.post(f"{OLLAMA_BASE_URL}/api/generate", json=payload)
        resp.raise_for_status()
        return resp.json()["response"]


async def generate_json(prompt: str, system: str = "", model: str | None = None) -> dict:
    """Generate a structured JSON response from Ollama.

    Uses Ollama's `format: "json"` parameter to enforce JSON output mode.
    Falls back to extracting JSON from markdown code blocks if direct
    parsing fails.

    Args:
        prompt: The user prompt requesting JSON output.
        system: Optional system prompt.
        model: Override the default model.

    Returns:
        Parsed dict from the LLM's JSON response.

    Raises:
        json.JSONDecodeError: If response cannot be parsed as JSON.
        httpx.HTTPStatusError: If Ollama returns a non-2xx status code.
    """
    model = model or OLLAMA_MODEL
    payload = {
        "model": model,
        "prompt": prompt,
        "stream": False,
        "format": "json",
        "options": {"temperature": 0.2, "num_predict": 8192, "num_ctx": 8192},
    }
    if system:
        payload["system"] = system
    # Disable thinking mode for qwen3 models (interferes with JSON output)
    if "qwen3" in model:
        payload["options"]["num_predict"] = 8192

    async with httpx.AsyncClient(timeout=OLLAMA_TIMEOUT) as client:
        resp = await client.post(f"{OLLAMA_BASE_URL}/api/generate", json=payload)
        resp.raise_for_status()
        raw = resp.json()["response"]

    # Parse JSON robustly
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        # Try to extract JSON from markdown code blocks
        if "```json" in raw:
            start = raw.index("```json") + 7
            end = raw.index("```", start)
            return json.loads(raw[start:end].strip())
        elif "```" in raw:
            start = raw.index("```") + 3
            end = raw.index("```", start)
            return json.loads(raw[start:end].strip())
        raise


async def chat(messages: list[dict], system: str = "", model: str | None = None) -> str:
    """Multi-turn chat completion using the /api/chat endpoint.

    Args:
        messages: Conversation history as list of {"role": ..., "content": ...} dicts.
        system: Optional system prompt (prepended as a system message).
        model: Override the default model.

    Returns:
        The assistant's text response.

    Raises:
        httpx.HTTPStatusError: If Ollama returns a non-2xx status code.
    """
    model = model or OLLAMA_MODEL
    chat_messages = []
    if system:
        chat_messages.append({"role": "system", "content": system})
    chat_messages.extend(messages)

    payload = {
        "model": model,
        "messages": chat_messages,
        "stream": False,
        "options": {"temperature": 0.3, "num_predict": 4096},
    }

    async with httpx.AsyncClient(timeout=OLLAMA_TIMEOUT) as client:
        resp = await client.post(f"{OLLAMA_BASE_URL}/api/chat", json=payload)
        resp.raise_for_status()
        return resp.json()["message"]["content"]


async def chat_vision(messages: list[dict], images: list[str], system: str = "", model: str | None = None) -> str:
    """Multi-turn chat with vision model for image analysis.

    Sends images to a multimodal model WITHOUT forcing JSON output format,
    allowing the model to freely describe what it sees in the diagrams.

    Args:
        messages: Conversation history.
        images: List of base64-encoded image strings.
        system: Optional system prompt.
        model: Override the default model (should be a vision-capable model).

    Returns:
        The model's text description of the images.

    Raises:
        httpx.HTTPStatusError: If Ollama returns a non-2xx status code.
    """
    from config import OLLAMA_VISION_MODEL
    model = model or OLLAMA_VISION_MODEL

    chat_messages = []
    if system:
        chat_messages.append({"role": "system", "content": system})
    chat_messages.extend(messages)

    # Attach images to the last user message
    for i in range(len(chat_messages) - 1, -1, -1):
        if chat_messages[i]["role"] == "user":
            chat_messages[i] = {**chat_messages[i], "images": images}
            break

    payload = {
        "model": model,
        "messages": chat_messages,
        "stream": False,
        "think": False,
        "options": {"temperature": 0.2, "num_predict": 8192},
    }

    async with httpx.AsyncClient(timeout=OLLAMA_TIMEOUT) as client:
        resp = await client.post(f"{OLLAMA_BASE_URL}/api/chat", json=payload)
        if resp.status_code == 400 and "think" in resp.text:
            # Model without thinking support rejects the flag
            payload.pop("think")
            resp = await client.post(f"{OLLAMA_BASE_URL}/api/chat", json=payload)
        resp.raise_for_status()
        return resp.json()["message"]["content"]


async def chat_json(messages: list[dict], system: str = "", model: str | None = None, images: list[str] | None = None) -> dict:
    """Multi-turn chat completion that returns structured JSON.

    Combines chat history context with JSON format enforcement.
    Used when the orchestrator needs structured data from a conversation.

    Args:
        messages: Conversation history.
        system: Optional system prompt.
        model: Override the default model.
        images: Optional list of base64-encoded image strings for multimodal models.

    Returns:
        Parsed dict from the LLM's JSON response.

    Raises:
        json.JSONDecodeError: If response cannot be parsed as JSON.
        httpx.HTTPStatusError: If Ollama returns a non-2xx status code.
    """
    model = model or OLLAMA_MODEL
    chat_messages = []
    if system:
        chat_messages.append({"role": "system", "content": system})
    chat_messages.extend(messages)

    # Attach images to the last user message if provided
    if images:
        for i in range(len(chat_messages) - 1, -1, -1):
            if chat_messages[i]["role"] == "user":
                chat_messages[i] = {**chat_messages[i], "images": images}
                break

    payload = {
        "model": model,
        "messages": chat_messages,
        "stream": False,
        "format": "json",
        "options": {"temperature": 0.2, "num_predict": 4096, "num_ctx": 8192},
    }

    # In JSON mode the model sometimes loops until the token cap; a normal project needs ~1000-2800 tokens.
    last_error: Exception | None = None
    for attempt in range(2):
        payload["options"]["seed"] = attempt + 1
        try:
            async with httpx.AsyncClient(timeout=OLLAMA_TIMEOUT) as client:
                resp = await client.post(f"{OLLAMA_BASE_URL}/api/chat", json=payload)
                resp.raise_for_status()
                raw = resp.json()["message"]["content"]
            try:
                return json.loads(raw)
            except json.JSONDecodeError as e:
                if "```json" in raw:
                    start = raw.index("```json") + 7
                    end = raw.index("```", start)
                    return json.loads(raw[start:end].strip())
                logger.error("chat_json attempt %d: invalid JSON (%d chars), start: %r, end: %r",
                             attempt + 1, len(raw), raw[:300], raw[-300:])
                last_error = e
        except httpx.TimeoutException as e:
            logger.error("chat_json attempt %d: timeout after %ss", attempt + 1, OLLAMA_TIMEOUT)
            last_error = e
    raise last_error
