"""
FastAPI application for the DevsForge AI Orchestrator service.

This is the HTTP entry point for the AI-powered DEVS project generator.
It exposes the following endpoints:

    GET  /health           - Service health check
    POST /chat             - Main conversational interaction with the AI agent
    POST /validate         - Validate a project specification against DEVS rules
    POST /generate         - Generate XML + code files from a validated project
    GET  /session/{id}     - Get session state (message count, project status)
    DELETE /session/{id}   - Clear a session's data

Architecture:
    Frontend (JS) → PHP proxy (ai_chat.php) → this service → Ollama LLM

The service maintains an in-memory session store (dict) for the MVP.
For production, replace with Redis or a database.
"""
from __future__ import annotations
import os
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Configure logging — show vision model output for diagnosing image extraction
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(name)s] %(levelname)s: %(message)s",
    datefmt="%H:%M:%S"
)

from config import HOST, PORT, CODE_OUTPUT_PATH
from schemas import (
    ChatRequest, ChatResponse, DevsForgeProject,
    ClarificationItem, ExtractionResponse
)
from orchestrator import process_message, _parse_raw_to_schema
from xml_generator import generate_xml
from code_generator import generate_code_files
from validators import validate_project


# In-memory session store (for MVP; replace with Redis/DB in production)
sessions: dict[str, dict] = {}


def _safe_output_path(*parts: str) -> str:
    """Join under CODE_OUTPUT_PATH, rejecting any path that would land outside it."""
    base = os.path.realpath(CODE_OUTPUT_PATH)
    path = os.path.realpath(os.path.join(base, *parts))
    if os.path.commonpath([base, path]) != base:
        raise HTTPException(status_code=400, detail=f"Invalid output path: {os.path.join(*parts)}")
    return path


def _makedirs_shared(path: str) -> None:
    """makedirs that leaves the new folders writable by every user, like the PHP backend (0777).

    This service runs as root and the web container builds as www-data: with the default umask
    cargo could not create Cargo.lock or target/ in the generated folders.
    """
    missing = []
    current = path
    while current and not os.path.isdir(current):
        missing.append(current)
        current = os.path.dirname(current)
    os.makedirs(path, exist_ok=True)
    for folder in missing:
        os.chmod(folder, 0o777)


def _write_shared(path: str, content: str) -> None:
    """Write a text file readable and writable by every user, like the PHP backend (0666)."""
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    os.chmod(path, 0o666)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan."""
    print(f"🚀 DevsForge AI Service starting on {HOST}:{PORT}")
    yield
    print("🛑 DevsForge AI Service shutting down")


app = FastAPI(
    title="DevsForge AI Service",
    description="AI-powered DEVS project generation for DevsForge",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# HEALTH
# ============================================================

@app.get("/health")
async def health():
    return {"status": "ok", "service": "devsforge-ai"}


# ============================================================
# CHAT ENDPOINT (main interaction)
# ============================================================

@app.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """Process a chat message and return AI response with project status."""
    session_id = request.session_id
    session = sessions.get(session_id, {"messages": [], "project": None, "images": []})

    # Add new user message(s) to session
    for msg in request.messages:
        content = msg.content
        # If images are attached, note them in the message context and store base64 data
        if request.images:
            img_names = [img.name for img in request.images]
            content += f"\n[User attached {len(request.images)} diagram image(s): {', '.join(img_names)}. These are IBD/STM diagrams — extract port names, states, transitions and connections EXACTLY as shown.]"
            # Store base64 image data in session for passing to the LLM
            session.setdefault("image_data", []).extend(
                [img.data.split(",")[1] if "," in img.data else img.data for img in request.images]
            )
        session["messages"].append({"role": msg.role, "content": content})

    # Process through orchestrator
    try:
        result = await process_message(session["messages"], session)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI processing error: {str(e)}")

    # Update session
    session["project"] = result.get("project")
    # Add assistant response to history
    session["messages"].append({"role": "assistant", "content": result["response"]})
    sessions[session_id] = session

    # Parse project if ready
    project_obj = None
    if result["project_ready"] and result["project"]:
        try:
            project_obj = _parse_raw_to_schema(result["project"])
        except Exception:
            pass

    return ChatResponse(
        role="assistant",
        content=result["response"],
        project_ready=result["project_ready"],
        project=project_obj,
        clarifications=[
            ClarificationItem(**c) for c in result.get("clarifications", [])
        ]
    )


# ============================================================
# VALIDATION ENDPOINT
# ============================================================

class ValidateRequest(BaseModel):
    project: dict
    session_id: str = "default"


class ValidateResponse(BaseModel):
    valid: bool
    issues: list[ClarificationItem] = []


@app.post("/validate", response_model=ValidateResponse)
async def validate(request: ValidateRequest):
    """Validate a project specification."""
    try:
        project = _parse_raw_to_schema(request.project)
        issues = validate_project(project)
        return ValidateResponse(valid=len(issues) == 0, issues=issues)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Validation error: {str(e)}")


# ============================================================
# GENERATE ENDPOINT
# ============================================================

class GenerateRequest(BaseModel):
    session_id: str = "default"
    project: dict | None = None  # Override project data


class GenerateResponse(BaseModel):
    success: bool
    xml_content: str = ""
    files_generated: list[str] = []
    message: str = ""


@app.post("/generate", response_model=GenerateResponse)
async def generate(request: GenerateRequest):
    """Generate XML and code files for a validated project."""
    # Get project from request or session
    raw_project = request.project
    if not raw_project:
        session = sessions.get(request.session_id)
        if not session or not session.get("project"):
            raise HTTPException(status_code=400, detail="No project data. Use /chat first.")
        raw_project = session["project"]

    try:
        project = _parse_raw_to_schema(raw_project)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid project data: {str(e)}")

    # Validate before generating
    issues = validate_project(project)
    if issues:
        return GenerateResponse(
            success=False,
            message=f"Project has {len(issues)} validation issue(s). Please resolve them first.",
            files_generated=[]
        )

    # Generate XML
    try:
        xml_content = generate_xml(project)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"XML generation error: {str(e)}")

    # Generate code files
    try:
        code_files = generate_code_files(project)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Code generation error: {str(e)}")

    # Write files to disk (every path is checked before writing anything)
    files_written = []
    xml_filename = project.project.xml_name
    if not xml_filename.endswith(".xml"):
        xml_filename += ".xml"
    xml_path = _safe_output_path(xml_filename)
    code_folder = project.project.code_folder
    code_base = _safe_output_path(code_folder)
    code_paths = {rel_path: _safe_output_path(code_folder, rel_path) for rel_path in code_files}
    try:
        # Write XML to code/ root
        _makedirs_shared(os.path.dirname(xml_path))
        _write_shared(xml_path, xml_content)
        files_written.append(xml_filename)

        # Write code files to subfolder
        _makedirs_shared(code_base)

        for rel_path, content in code_files.items():
            file_path = code_paths[rel_path]
            _makedirs_shared(os.path.dirname(file_path))
            _write_shared(file_path, content)
            files_written.append(f"{code_folder}/{rel_path}")

    except OSError as e:
        raise HTTPException(status_code=500, detail=f"File write error: {str(e)}")

    return GenerateResponse(
        success=True,
        xml_content=xml_content,
        files_generated=files_written,
        message=f"Project generated: {len(files_written)} files created."
    )


# ============================================================
# SESSION MANAGEMENT
# ============================================================

@app.delete("/session/{session_id}")
async def clear_session(session_id: str):
    """Clear a session's data."""
    sessions.pop(session_id, None)
    return {"success": True, "message": f"Session '{session_id}' cleared."}


@app.get("/session/{session_id}")
async def get_session(session_id: str):
    """Get current session state."""
    session = sessions.get(session_id)
    if not session:
        return {"exists": False}
    return {
        "exists": True,
        "message_count": len(session.get("messages", [])),
        "has_project": session.get("project") is not None,
    }


# ============================================================
# ENTRY POINT
# ============================================================

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=HOST, port=PORT, reload=True)
