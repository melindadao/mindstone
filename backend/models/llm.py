from typing import Any, List, Optional, Sequence, Tuple
import threading
import multiprocessing

from langchain_community.chat_models import ChatLlamaCpp

_llm = None
_llm_lock = threading.Lock()


def load_llm(
    model_path: str,
    *,
    temperature: float = 0.5,
    n_ctx: int = 2048,
    n_gpu_layers: int = 0,
    n_batch: int = 8,
    max_tokens: int = 512,
    n_threads: Optional[int] = None,
    repeat_penalty: float = 1.1,
    top_p: float = 0.95,
    verbose: bool = False,
    force_reload: bool = False,
) -> None:
    """
    Load the ChatLlamaCpp model into the module-level _llm variable.
    Call this once at process startup.
    """
    global _llm
    if n_threads is None:
        n_threads = max(1, multiprocessing.cpu_count() - 1)

    with _llm_lock:
        if _llm is not None and not force_reload:
            return

        # instantiate the model (blocking / heavy)
        _llm = ChatLlamaCpp(
            temperature=temperature,
            model_path=model_path,
            n_ctx=n_ctx,
            n_gpu_layers=n_gpu_layers,
            n_batch=n_batch,
            max_tokens=max_tokens,
            n_threads=n_threads,
            repeat_penalty=repeat_penalty,
            top_p=top_p,
            verbose=verbose,
        )


def get_llm() -> ChatLlamaCpp:
    if _llm is None:
        raise RuntimeError("LLM not loaded. Call load_llm(...) at startup.")
    return _llm


def generate(messages: Sequence[Tuple[str, str]]) -> Any:
    """
    Blocking call that runs the model on the provided messages and returns the raw result.
    Run this in a thread executor from async code.
    """
    llm = get_llm()
    return llm.invoke(list(messages))


def reload_llm(**load_kwargs: Any) -> None:
    """
    Reload/replace the model. Acquires the lock to avoid a half-initialized model being visible to callers.
    """
    load_llm(force_reload=True, **load_kwargs)
