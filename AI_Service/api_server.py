"""HTTP API for prediction and federated-training operations."""

import json
import os
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

import numpy as np
import requests
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from inference_server_files import (
    load_pipelines,
    predict_audio_from_wav,
    predict_ecg_from_image,
    predict_meta_from_features,
    temperature_scale,
)
from utils.audio_features import AUDIO_FEATURE_VERSION

ROOT = Path(__file__).resolve().parent
METRICS_PATH = ROOT / "federated_multitask_metrics_distributed.json"
PIPELINES_PATH = ROOT / "federated_multitask_pipelines_distributed.pkl"
TRAINING_LOG_PATH = ROOT / "training_runtime.log"
CLIENTS = {
    "ecg": "http://127.0.0.1:8001/health",
    "metadata": "http://127.0.0.1:8002/health",
    "audio": "http://127.0.0.1:8003/health",
}
META_FEATURES = [
    "age",
    "anaemia",
    "creatinine_phosphokinase",
    "diabetes",
    "ejection_fraction",
    "high_blood_pressure",
    "platelets",
    "serum_creatinine",
    "serum_sodium",
    "sex",
    "smoking",
    "time",
]
AUDIO_FEATURE_NAMES = (
    [f"MFCC {index}" for index in range(1, 14)]
    + [f"Chroma {index}" for index in range(1, 13)]
    + ["Zero-crossing rate", "Spectral centroid"]
)


def build_generalized_feedback(risk_probability, risk_label, risk_level, modalities, details):
    probability_text = f"{risk_probability:.1%}"
    if risk_level == "High":
        summary = f"The selected models returned a higher risk estimate ({probability_text}). A qualified clinician should review the original inputs and clinical context."
    elif risk_level == "Medium":
        summary = f"The selected models returned an intermediate risk estimate ({probability_text}). Review the result with the full clinical context."
    else:
        summary = f"The selected models returned a lower risk estimate ({probability_text}). This result does not rule out a health concern; interpret it with the full clinical context."

    contributors = []
    for modality, result in details.items():
        names = [item.get("name") for item in result.get("topFeatures", []) if item.get("name")]
        if modality == "ECG" and result.get("predictedClass"):
            contributors.append(f"ECG model class: {result['predictedClass']}")
        if names:
            contributors.append(f"{modality} influential model features: {', '.join(names)}")
        signals = (result.get("explanation") or {}).get("signals", [])
        if signals:
            contributors.extend(f"{modality}: {signal}" for signal in signals[:2])

    modality_text = ", ".join(modalities) if modalities else "none"
    details_text = " ".join(contributors)
    return (
        f"Generalized model feedback based on {modality_text}. {summary} "
        f"{details_text} This is an automated model estimate, not a diagnosis or treatment recommendation."
    ).strip()

app = FastAPI(title="Cardiac AI Service", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

_training_lock = threading.Lock()
_training_process = None


def _save_upload(upload: UploadFile, allowed_suffixes: set[str]) -> str:
    suffix = Path(upload.filename or "").suffix.lower()
    if suffix not in allowed_suffixes:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {suffix or 'none'}")

    data = upload.file.read(40 * 1024 * 1024 + 1)
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    if len(data) > 40 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds 40 MB")

    handle = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    try:
        handle.write(data)
        return handle.name
    finally:
        handle.close()


@app.get("/health")
def health():
    return {
        "status": "ok",
        "pipelines_available": PIPELINES_PATH.exists(),
        "metrics_available": METRICS_PATH.exists(),
    }


@app.get("/training/status")
def training_status():
    global _training_process
    with _training_lock:
        process = _training_process
        if process is not None and process.poll() is None:
            state = "running"
        elif process is not None and process.returncode == 0:
            state = "completed"
        elif process is not None:
            state = "failed"
        else:
            state = "idle"

    nodes = {}
    for name, url in CLIENTS.items():
        try:
            response = requests.get(url, timeout=2)
            response.raise_for_status()
            node_data = response.json()
            nodes[name] = {"online": True, **node_data}
            if name == "audio":
                nodes[name]["compatible"] = node_data.get("feature_version") == AUDIO_FEATURE_VERSION
        except Exception:
            nodes[name] = {"online": False}

    log_tail = ""
    if TRAINING_LOG_PATH.exists():
        try:
            log_tail = "\n".join(TRAINING_LOG_PATH.read_text(encoding="utf-8", errors="replace").splitlines()[-30:])
        except OSError:
            pass

    return {"status": state, "nodes": nodes, "log": log_tail, "configured_rounds": 3}


@app.get("/training/metrics")
def training_metrics():
    if not METRICS_PATH.exists():
        raise HTTPException(status_code=404, detail="No training metrics are available yet")
    try:
        return json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise HTTPException(status_code=500, detail=f"Could not read training metrics: {error}") from error


@app.post("/training/start", status_code=202)
def start_training():
    global _training_process
    with _training_lock:
        if _training_process is not None and _training_process.poll() is None:
            raise HTTPException(status_code=409, detail="Federated training is already running")

        for name, url in CLIENTS.items():
            try:
                response = requests.get(url, timeout=2)
                response.raise_for_status()
            except Exception as error:
                raise HTTPException(status_code=503, detail=f"{name} client is not reachable on port {url.rsplit(':', 1)[-1].split('/')[0]}") from error
            if name == "audio" and response.json().get("feature_version") != AUDIO_FEATURE_VERSION:
                raise HTTPException(
                    status_code=409,
                    detail="Audio client is running old code. Restart clients.client3_node before training."
                )

        log_handle = open(TRAINING_LOG_PATH, "w", encoding="utf-8")
        try:
            _training_process = subprocess.Popen(
                [sys.executable, "federated_server_distributed.py"],
                cwd=ROOT,
                stdout=log_handle,
                stderr=subprocess.STDOUT,
            )
        finally:
            log_handle.close()

    return {"success": True, "status": "running", "message": "Federated training started"}


@app.post("/predict")
def predict(
    clinical_features: str | None = Form(default=None),
    ecg_file: UploadFile | None = File(default=None),
    audio_file: UploadFile | None = File(default=None),
):
    if not PIPELINES_PATH.exists():
        raise HTTPException(status_code=503, detail="No trained pipelines found. Run federated training first.")

    try:
        features = None
        if clinical_features:
            features = json.loads(clinical_features)
            if not isinstance(features, list) or len(features) != len(META_FEATURES):
                raise HTTPException(status_code=400, detail=f"Metadata requires {len(META_FEATURES)} ordered numeric features")
            features = np.asarray(features, dtype=float)
            if not np.isfinite(features).all():
                raise HTTPException(status_code=400, detail="Metadata values must be finite numbers")

        if features is None and ecg_file is None and audio_file is None:
            raise HTTPException(status_code=400, detail="Provide metadata, an ECG image, or a heart-sound WAV")

        temp_paths = []
        results = {}
        try:
            if ecg_file is not None:
                ecg_path = _save_upload(ecg_file, {".png", ".jpg", ".jpeg"})
                temp_paths.append(ecg_path)
                out = predict_ecg_from_image(ecg_path)
                probability = temperature_scale(out["risk_prob"], 1.5)
                results["ECG"] = {
                    "riskProbability": probability,
                    "predictedClass": out.get("reason_label"),
                    "classProbabilities": out.get("raw_probs", []),
                }
                try:
                    from explainability.ecg_explainer import explain_ecg

                    results["ECG"]["explanation"] = explain_ecg(
                        ecg_path,
                        load_pipelines()["ecg"],
                        out,
                    )
                except Exception as explanation_error:
                    results["ECG"]["explanation"] = {
                        "modality": "ecg",
                        "signals": [
                            "The ECG classifier selected the reported class using image features.",
                            f"Grad-CAM detail was unavailable: {explanation_error}",
                        ],
                    }

            if features is not None:
                raw_probability, _ = predict_meta_from_features(features)
                probability = temperature_scale(raw_probability, 1.3)
                pipeline = load_pipelines()["meta"]
                importance = np.asarray(pipeline["model"].feature_importances_)
                selected = np.asarray(pipeline.get("selected_indices", np.arange(len(importance))), dtype=int)
                names = np.asarray(META_FEATURES)[selected[:len(importance)]]
                top = np.argsort(importance)[::-1][:3]
                top_features = [
                    {"name": str(names[index]), "importance": float(importance[index])}
                    for index in top if index < len(names)
                ]
                try:
                    from explainability.meta_explainer import explain_meta

                    meta_explanation = explain_meta(features, pipeline)
                    mapped_indices = [
                        int(selected[item["feature_index"]])
                        for item in meta_explanation["top_contributing_features"]
                        if item["feature_index"] < len(selected)
                    ]
                except Exception:
                    mapped_indices = []
                results["Metadata"] = {
                    "riskProbability": probability,
                    "topFeatures": top_features,
                    "explanation": {
                        "modality": "metadata",
                        "topContributingFeatureIndices": mapped_indices,
                        "summary": "Top features are ranked by this model's feature importance; importance does not establish causation.",
                    },
                }

            if audio_file is not None:
                audio_path = _save_upload(audio_file, {".wav"})
                temp_paths.append(audio_path)
                raw_probability, risk_label = predict_audio_from_wav(audio_path)
                probability = temperature_scale(raw_probability, 0.8)
                audio_pipeline = load_pipelines()["audio"]
                importance = np.asarray(audio_pipeline["model"].feature_importances_)
                selected = np.asarray(
                    audio_pipeline.get("selected_indices", np.arange(len(importance))),
                    dtype=int,
                )
                top_indices = np.argsort(importance)[::-1][:3]
                top_features = [
                    {
                        "name": AUDIO_FEATURE_NAMES[selected[index]],
                        "importance": float(importance[index]),
                    }
                    for index in top_indices
                    if index < len(selected) and 0 <= selected[index] < len(AUDIO_FEATURE_NAMES)
                ]
                try:
                    from explainability.audio_explainer import explain_audio

                    audio_explanation = explain_audio(audio_path, audio_pipeline)
                except Exception as explanation_error:
                    audio_explanation = {
                        "modality": "audio",
                        "signals": [f"Audio feature explanation unavailable: {explanation_error}"],
                    }
                results["Audio"] = {
                    "riskProbability": probability,
                    "riskLabel": "At-risk" if risk_label else "Normal",
                    "topFeatures": top_features,
                    "explanation": audio_explanation,
                }
        finally:
            for temp_path in temp_paths:
                try:
                    os.unlink(temp_path)
                except OSError:
                    pass

        probabilities = [item["riskProbability"] for item in results.values()]
        mean_probability = float(np.mean(probabilities))
        risk_label = "At-risk" if mean_probability >= 0.5 else "Normal"
        risk_level = "Low" if mean_probability < 0.33 else "Medium" if mean_probability < 0.66 else "High"
        explanation = "\n".join(
            f"{name}: estimated risk probability {item['riskProbability']:.1%}."
            for name, item in results.items()
        )
        generalized_feedback = build_generalized_feedback(
            mean_probability,
            risk_label,
            risk_level,
            list(results.keys()),
            results,
        )

        return {
            "success": True,
            "riskProbability": mean_probability,
            "riskLabel": risk_label,
            "predictedRisk": risk_level,
            "modalitiesUsed": list(results.keys()),
            "details": results,
            "explanation": explanation,
            "generalizedFeedback": generalized_feedback,
            "feedbackType": "generalized-model-output",
        }
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=500, detail=f"Prediction failed: {error}") from error

