from typing import Any, List, Optional
import threading

from transformers import pipeline

_classifier = None
_classifier_lock = threading.Lock()


def load_classifier(model_name: str = "j-hartmann/emotion-english-distilroberta-base", **pipeline_kwargs) -> None:
    """
    Load the HF pipeline once per process into module-level _classifier.
    Call at app startup.
    """
    global _classifier
    with _classifier_lock:
        if _classifier is not None:
            return
        _classifier = pipeline("text-classification", model=model_name, return_all_scores=True, **pipeline_kwargs)


def get_classifier():
    if _classifier is None:
        raise RuntimeError("Classifier not loaded. Call load_classifier(...) at startup.")
    return _classifier


def predict(text: str) -> List[Any]:
    """
    Blocking call: call the pipeline on a single string.
    Run this in a thread executor from async code.
    """
    clf = get_classifier()
    # pipeline can accept a single string or a list; for clarity use a single string
    return clf(text)


def reload_classifier(model_name: Optional[str] = None, force: bool = True, **pipeline_kwargs) -> None:
    """
    Reload classifier (blocking). If model_name not provided, reuses previous params.
    Note: caller should ensure safe usage (this acquires the internal lock).
    """
    global _classifier
    with _classifier_lock:
        # throw away old instance, re-create
        _classifier = None
        load_classifier(model_name=model_name or "j-hartmann/emotion-english-distilroberta-base", **pipeline_kwargs)
