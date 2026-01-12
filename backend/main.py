import os
import asyncio
from concurrent.futures import ThreadPoolExecutor
from typing import List, Tuple, Any

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, constr, validator

from models.classifier import load_classifier, predict as classifier_predict
from models.llm import load_llm, generate as llm_generate

from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

origins = [
    "http://localhost:3000",
    # Add other allowed origins here
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,          # A list of origins allowed to access the API
    allow_credentials=True,         # Allow cookies/authorization headers to be included in requests
    allow_methods=["*"],            # Allow all methods (GET, POST, PUT, etc.)
    allow_headers=["*"],            # Allow all headers
)

# Config via env (or .env + python-dotenv in development)
HF_MODEL_NAME = os.getenv("HF_MODEL_NAME", "j-hartmann/emotion-english-distilroberta-base")
LLM_MODEL_PATH = os.getenv(
    "LLM_MODEL_PATH",
    "/home/todayfirasans/Documents/panw-2026/models/tinyllama-1.1b-chat-v1.0.Q5_K_M.gguf",
)
MAX_TEXT_LEN = int(os.getenv("MAX_TEXT_LEN", 200_000))
MAX_WORKERS = int(os.getenv("MAX_WORKERS", 4))
ADMIN_TOKEN = os.getenv("ADMIN_TOKEN", "")  # optional safeguard for reload endpoints

app = FastAPI(title="Multi-Model FastAPI")


# --- Request/Response models
class TextPayload(BaseModel):
    text: constr(min_length=1, max_length=MAX_TEXT_LEN)


class Message(BaseModel):
    role: constr(strip_whitespace=True)
    content: constr(min_length=1, max_length=MAX_TEXT_LEN)

    @validator("role")
    def validate_role(cls, v: str):
        if v not in {"system", "user", "human", "assistant"}:
            raise ValueError("role must be one of: system, user, human, assistant")
        return v


class MessagesPayload(BaseModel):
    messages: List[Message]


# --- Startup / Shutdown
@app.on_event("startup")
def startup_event():
    # Load both models once per process
    load_classifier(model_name=HF_MODEL_NAME)
    load_llm(
        model_path=LLM_MODEL_PATH,
        temperature=float(os.getenv("LLM_TEMPERATURE", 0.5)),
        n_ctx=int(os.getenv("LLM_N_CTX", 2000)),
        n_gpu_layers=int(os.getenv("LLM_N_GPU_LAYERS", 2)),
        n_batch=int(os.getenv("LLM_N_BATCH", 100)),
        max_tokens=int(os.getenv("LLM_MAX_TOKENS", 512)),
        n_threads=int(os.getenv("LLM_N_THREADS", 0)) or None,
        repeat_penalty=float(os.getenv("LLM_REPEAT_PENALTY", 1.5)),
        top_p=float(os.getenv("LLM_TOP_P", 0.5)),
        verbose=bool(os.getenv("LLM_VERBOSE", "False").lower() in ("1", "true")),
    )
    # single executor used for blocking model calls
    app.state.executor = ThreadPoolExecutor(max_workers=MAX_WORKERS)


@app.on_event("shutdown")
def shutdown_event():
    executor = getattr(app.state, "executor", None)
    if executor:
        executor.shutdown(wait=True)


# --- Endpoints
@app.post("/classify")
async def classify(payload: TextPayload):
    loop = asyncio.get_running_loop()
    try:
        raw = await loop.run_in_executor(app.state.executor, classifier_predict, payload.text)
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"classifier error: {e}")
    return {"raw": raw}


@app.post("/generate")
async def generate_endpoint(payload: MessagesPayload):
    loop = asyncio.get_running_loop()
    messages_tuples: List[Tuple[str, str]] = [(m.role, m.content) for m in payload.messages]
    try:
        raw = await loop.run_in_executor(app.state.executor, llm_generate, messages_tuples)
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"llm error: {e}")
    return {"raw": raw}


@app.get("/health")
async def health():
    return {"status": "ok"}
