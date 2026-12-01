# FL Cardiac Dashboard

A research-oriented cardiovascular risk assessment project that combines a web dashboard with a distributed, multimodal federated-learning service. It supports clinical metadata, ECG images, and phonocardiogram (PCG) heart-sound recordings, and provides prediction reports and training metrics through a role-based dashboard.

The project is intended for research and decision-support prototyping. Its outputs are model estimates, not diagnoses or treatment recommendations.

---

## Overview

The application has three main components:

* **Frontend:** React dashboard for account verification, patient assessments, prediction reports, and federated-training status.
* **Backend:** Express API for authentication, role-based access, patient and prediction records, and communication with the AI service. MongoDB stores application data.
* **AI service:** Python/FastAPI inference API and three independent federated-learning client nodes for ECG images, clinical metadata, and heart-sound audio.

The client nodes train locally on their modality-specific datasets. During federated rounds, the server coordinates training and exchanges encrypted model pipelines rather than combining the underlying patient datasets.

---

## Features

### Multimodal risk assessment

Choose one or more available modalities:

* **Clinical metadata:** 12 ordered numerical and binary inputs processed by a standardized XGBoost model.
* **ECG image:** PNG or JPEG input processed by a model using image features and an ECG classifier.
* **Heart sound:** WAV input processed using audio features such as MFCCs, chroma, zero-crossing rate, and spectral centroid.

When multiple modalities are selected, the AI service averages their risk probabilities and returns an overall risk label and risk level. The application stores the result as a prediction report.

### Federated training

* Three independent clients train on their local modality datasets.
* A central Python server coordinates three training rounds and records evaluation metrics.
* Client health, training status, and metrics are available in the dashboard.
* The dashboard's **Training** page can start training after all three client nodes are online.

### Explainability and feedback

The AI service provides modality-specific explanatory signals, including Grad-CAM-oriented ECG explanations and model feature-importance summaries for metadata and audio. It returns generalized feedback based on model outputs; it is not clinical advice.

### Dashboard and access

* Email OTP verification and JWT-based sign-in.
* Role-based access for **Admin**, **Clinician**, and **Viewer** accounts.
* Overview of saved assessments, prediction history, training status, and metrics.
* Patient records and prediction reports are stored in MongoDB.

---

## Architecture

```text
React + Vite dashboard (localhost:5173)
                 |
                 v
Express API + MongoDB (localhost:5000)
                 |
                 v
Python FastAPI inference/training API (localhost:8004)
        |              |               |
        v              v               v
    ECG client     Metadata client   Audio client
    port 8001       port 8002         port 8003
```

The Node backend starts the bundled AI HTTP API automatically by default. The three federated client nodes are separate processes and must be started before training.

---

## Technology Stack

* **Frontend:** React, Vite, React Router, Axios, Recharts
* **Backend:** Node.js, Express, MongoDB, Mongoose, JWT, Nodemailer
* **AI/API:** Python, FastAPI, scikit-learn, XGBoost, TensorFlow/Keras, librosa
* **Privacy and explainability:** Fernet-encrypted pipeline exchange, Grad-CAM, feature-importance explanations

---

## Repository Structure

```text
Cardiac/
├── AI_Service/
│   ├── clients/                   # ECG, metadata, and audio training nodes
│   ├── datasets/                  # Local modality datasets
│   ├── explainability/            # Modality-specific explanation helpers
│   ├── llm/                       # Local feedback/personalization components
│   ├── utils/                     # Audio features and encryption utilities
│   ├── api_server.py              # FastAPI prediction and training API
│   ├── federated_server_distributed.py
│   ├── inference_server_files.py
│   ├── run_demo_files.py
│   ├── requirements.txt
│   └── README.md                  # Detailed AI service documentation
├── Backend/
│   ├── config/                    # MongoDB connection
│   ├── controllers/               # Authentication, patients, predictions, training
│   ├── middleware/                # JWT and role authorization
│   ├── models/                    # MongoDB models
│   ├── routes/
│   ├── scripts/                   # Heartbeat data import utilities
│   ├── services/                  # Email services
│   ├── server.js
│   └── package.json
├── Frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── layouts/
│   │   ├── pages/
│   │   └── services/
│   └── package.json
└── README.md
```

---

## Requirements

* Windows, macOS, or Linux
* Node.js 18 or later and npm
* Python 3.10 or later
* A MongoDB instance (local or hosted)
* Email credentials for sending registration verification codes

---

## Setup

### 1. Configure the backend

Create `Backend/.env` with your own values:

```dotenv
MONGO_URI=mongodb://127.0.0.1:27017/fl_cardiac
JWT_SECRET=replace-with-a-long-random-secret
EMAIL_USER=your-sender@gmail.com
EMAIL_PASS=your-email-app-password

# Optional
PORT=5000
# PYTHON_EXECUTABLE=C:\full\path\to\AI_Service\.venv\Scripts\python.exe
```

`EMAIL_PASS` should be an app password when using Gmail. Keep this file and all credentials private; do not commit secrets.

Install backend dependencies:

```powershell
cd Backend
npm install
```

### 2. Install AI service dependencies

From the repository root in PowerShell:

```powershell
cd AI_Service
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

If PowerShell blocks activation, use the Python executable directly:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

The backend defaults to launching Python with `py`. If that does not select the environment containing the AI dependencies, set `PYTHON_EXECUTABLE` in `Backend/.env` to the full path of the AI service virtual environment's `python.exe`.

### 3. Install frontend dependencies

```powershell
cd Frontend
npm install
```

---

## Running the Application

Run each client node in its own terminal. Start these commands from the `AI_Service` directory:

```powershell
cd AI_Service
python -m clients.client1_node
```

```powershell
cd AI_Service
python -m clients.client2_node
```

```powershell
cd AI_Service
python -m clients.client3_node
```

With the Python environment activated, start the backend in another terminal:

```powershell
cd Backend
npm run dev
```

The backend connects to MongoDB and starts the Python inference/training API on `http://127.0.0.1:8004` unless configured otherwise.

Start the frontend in a separate terminal:

```powershell
cd Frontend
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`). Register an account and verify it using the emailed OTP. The frontend calls the backend at `http://localhost:5000/api`.

---

## Federated Training and Predictions

### Train from the dashboard

1. Start all three client nodes.
2. Start the backend and frontend.
3. Sign in with an **Admin** account and open **Training**.
4. Confirm all three nodes are online, then select **Start federated training**.
5. Review the training status and validation metrics in the dashboard.

Do not also run `federated_server_distributed.py` manually while training is active from the dashboard.

### Train from the command line

Alternatively, after starting the three client nodes, open a terminal in `AI_Service` and run:

```powershell
python federated_server_distributed.py
```

This writes the federated pipeline and evaluation metrics to the AI service directory.

### Run a prediction

After training has produced pipelines, use the dashboard's **Prediction** page to submit clinical metadata, an ECG image, a WAV recording, or a supported combination. The generated prediction and report are saved to the backend database.

The AI service's local CLI/demo workflows are documented in [AI_Service/README.md](AI_Service/README.md).

---

## API Endpoints

The Express API is mounted under `http://localhost:5000/api`:

| Route | Purpose |
| --- | --- |
| `/auth` | Registration, OTP verification, login, and current-user information |
| `/patients` | Create and list patient assessment records |
| `/predictions` | Run predictions and retrieve prediction history |
| `/training` | Check client/training status, read metrics, and start training |

The Python service runs on port `8004` by default. The client nodes use ports `8001` (ECG), `8002` (metadata), and `8003` (audio).

---

## Intended Use and Safety

This software is an academic and research prototype for federated learning, multimodal cardiovascular risk modeling, and dashboard integration. It has not been established here as a clinically validated medical device. Risk labels, probabilities, and explanations are algorithmic estimates and must not be used as a substitute for professional medical judgment, diagnosis, or treatment.

Federated learning and encrypted pipeline exchange do not by themselves guarantee privacy or security. Use only appropriately authorized data and secure, access-controlled environments.

---

## License

No root-level license file is currently included. See [AI_Service/README.md](AI_Service/README.md) for the AI component's stated academic/research-use scope, and confirm the applicable terms before redistribution or deployment.
