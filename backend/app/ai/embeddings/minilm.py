from __future__ import annotations

import hashlib
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
import onnxruntime as ort
from huggingface_hub import hf_hub_download
from tokenizers import Tokenizer

from backend.app.core.config import settings
from backend.app.storage.supabase_client import SupabaseClient


class MiniLMEmbedder:
    """
    Runs the official Hugging Face `sentence-transformers/all-MiniLM-L6-v2` model
    locally via ONNX Runtime + Hugging Face `tokenizers` + NumPy mean pooling + L2 norm.
    Produces identical 384-dimensional unit embeddings without requiring 2.5 GB PyTorch.
    """

    def __init__(self, model_name: str | None = None):
        self.model_name = model_name or settings.MINILM_MODEL
        self._session: Optional[ort.InferenceSession] = None
        self._tokenizer: Optional[Tokenizer] = None
        self._load_error: Optional[str] = None
        self._model_path: Optional[str] = None

    def _ensure_loaded(self) -> None:
        if self._session is not None and self._tokenizer is not None:
            return
        cache_dir = Path(settings.HF_HOME)
        cache_dir.mkdir(parents=True, exist_ok=True)
        os.environ["HF_HOME"] = str(cache_dir)

        try:
            tok_path = hf_hub_download(
                repo_id=self.model_name,
                filename="tokenizer.json",
                cache_dir=str(cache_dir),
            )
            onnx_path = hf_hub_download(
                repo_id=self.model_name,
                filename="onnx/model.onnx",
                cache_dir=str(cache_dir),
            )
            tokenizer = Tokenizer.from_file(tok_path)
            tokenizer.enable_truncation(max_length=256)
            tokenizer.enable_padding(pad_id=0, pad_token="[PAD]")

            sess_opts = ort.SessionOptions()
            sess_opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
            session = ort.InferenceSession(
                onnx_path,
                sess_options=sess_opts,
                providers=["CPUExecutionProvider"],
            )
            self._tokenizer = tokenizer
            self._session = session
            self._model_path = onnx_path
            self._load_error = None
        except Exception as exc:
            self._load_error = str(exc)
            raise RuntimeError(
                f"Failed to load Hugging Face MiniLM model '{self.model_name}': {exc}"
            ) from exc

    def status(self) -> Dict[str, Any]:
        return {
            "model_name": self.model_name,
            "runtime": "onnxruntime",
            "hf_cache_dir": settings.HF_HOME,
            "loaded": self._session is not None,
            "dimensions": 384,
            "error": self._load_error,
        }

    def embed_texts(self, texts: List[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, 384), dtype=np.float32)
        self._ensure_loaded()
        assert self._tokenizer is not None and self._session is not None

        cleaned = [t.strip() if t and t.strip() else " " for t in texts]
        encoded = self._tokenizer.encode_batch(cleaned)

        input_ids = np.array([e.ids for e in encoded], dtype=np.int64)
        attention_mask = np.array([e.attention_mask for e in encoded], dtype=np.int64)
        token_type_ids = np.array([e.type_ids for e in encoded], dtype=np.int64)

        input_names = {inp.name for inp in self._session.get_inputs()}
        feed: Dict[str, np.ndarray] = {
            "input_ids": input_ids,
            "attention_mask": attention_mask,
        }
        if "token_type_ids" in input_names:
            feed["token_type_ids"] = token_type_ids

        outputs = self._session.run(None, feed)
        token_embeddings = outputs[0]  # (batch, seq_len, 384)

        # Exact Sentence-Transformers mean pooling with attention mask
        mask_expanded = np.expand_dims(attention_mask, axis=-1).astype(np.float32)
        sum_embeddings = np.sum(token_embeddings * mask_expanded, axis=1)
        sum_mask = np.clip(np.sum(mask_expanded, axis=1), a_min=1e-9, a_max=None)
        pooled = sum_embeddings / sum_mask

        # L2 normalize
        norms = np.linalg.norm(pooled, axis=1, keepdims=True)
        norms = np.clip(norms, a_min=1e-12, a_max=None)
        normalized = (pooled / norms).astype(np.float32)
        return normalized


embedder = MiniLMEmbedder()


def cosine_similarity(vec_a: np.ndarray, vec_b: np.ndarray) -> float:
    denom = float(np.linalg.norm(vec_a) * np.linalg.norm(vec_b))
    if denom <= 1e-12:
        return 0.0
    score = float(np.dot(vec_a, vec_b) / denom)
    return max(-1.0, min(1.0, score))


def build_competency_embedding_text(comp: Dict[str, Any], framework: Dict[str, Any]) -> str:
    pcs = comp.get("performance_criteria") or []
    pc_text = "; ".join(str(p) for p in pcs if p)
    parts = [
        f"Qualification: {framework.get('title', '')} ({framework.get('trade', '')})",
        f"Competency: {comp.get('title', '')}",
        f"Description: {comp.get('description', '')}",
    ]
    if pc_text:
        parts.append(f"Performance criteria: {pc_text}")
    return " | ".join(parts)


def compute_text_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:24]


def ensure_competency_embeddings(
    sb: SupabaseClient,
    frameworks_by_id: Dict[str, Dict[str, Any]],
    competencies: List[Dict[str, Any]],
    force_reindex: bool = False,
) -> Dict[str, np.ndarray]:
    """
    Returns {competency_id: 384-d numpy vector} using Supabase `qualification_embeddings`
    as persistent cache and computing missing/changed entries with Hugging Face MiniLM.
    """
    existing_rows = sb.select(
        "qualification_embeddings",
        filters={"model_name": f"eq.{embedder.model_name}"},
    )
    existing_map = {r["competency_id"]: r for r in existing_rows}

    vectors: Dict[str, np.ndarray] = {}
    to_compute: List[tuple[Dict[str, Any], str, str]] = []

    for comp in competencies:
        fw = frameworks_by_id.get(comp["framework_id"], {})
        text = build_competency_embedding_text(comp, fw)
        t_hash = compute_text_hash(text)
        cached = existing_map.get(comp["id"])
        if not force_reindex and cached and cached.get("text_hash") == t_hash and isinstance(cached.get("embedding"), list):
            vectors[comp["id"]] = np.array(cached["embedding"], dtype=np.float32)
        else:
            to_compute.append((comp, text, t_hash))

    if to_compute:
        texts = [item[1] for item in to_compute]
        computed = embedder.embed_texts(texts)
        upsert_rows: List[Dict[str, Any]] = []
        for idx, (comp, text, t_hash) in enumerate(to_compute):
            vec = computed[idx]
            vectors[comp["id"]] = vec
            upsert_rows.append(
                {
                    "framework_id": comp["framework_id"],
                    "competency_id": comp["id"],
                    "model_name": embedder.model_name,
                    "text_hash": t_hash,
                    "source_text": text[:1500],
                    "dimensions": int(vec.shape[0]),
                    "embedding": [round(float(x), 6) for x in vec.tolist()],
                }
            )
        sb.insert(
            "qualification_embeddings",
            upsert_rows,
            upsert=True,
            on_conflict="competency_id,model_name",
        )

    return vectors
