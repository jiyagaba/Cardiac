import { useState } from "react";
import { Activity, Brain, FileText, HeartPulse, Image, LoaderCircle, Music, Upload } from "lucide-react";
import API from "../services/api";
import "../styles/Dashboard.css";

const featureFields = [
    { key: "anaemia", label: "Anaemia", binary: true },
    { key: "creatinine_phosphokinase", label: "Creatinine phosphokinase (mcg/L)" },
    { key: "diabetes", label: "Diabetes", binary: true },
    { key: "ejection_fraction", label: "Ejection fraction (%)" },
    { key: "high_blood_pressure", label: "High blood pressure", binary: true },
    { key: "platelets", label: "Platelets (kiloplatelets/mL)" },
    { key: "serum_creatinine", label: "Serum creatinine (mg/dL)" },
    { key: "serum_sodium", label: "Serum sodium (mEq/L)" },
    { key: "smoking", label: "Smoking", binary: true },
    { key: "time", label: "Follow-up period (days)" },
];

const orderedFeatures = [
    "age", "anaemia", "creatinine_phosphokinase", "diabetes",
    "ejection_fraction", "high_blood_pressure", "platelets",
    "serum_creatinine", "serum_sodium", "sex", "smoking", "time",
];

const Prediction = () => {
    const [modalities, setModalities] = useState({ metadata: true, ecg: false, audio: false });
    const [values, setValues] = useState({ age: "", gender: "", ...Object.fromEntries(featureFields.map(({ key }) => [key, ""])) });
    const [ecgFile, setEcgFile] = useState(null);
    const [audioFile, setAudioFile] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [result, setResult] = useState(null);

    const toggleModality = (name) => setModalities((current) => ({ ...current, [name]: !current[name] }));
    const updateValue = (event) => setValues((current) => ({ ...current, [event.target.name]: event.target.value }));

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError("");
        setResult(null);

        if (!Object.values(modalities).some(Boolean)) {
            setError("Choose at least one data modality.");
            return;
        }
        if (modalities.metadata && Object.values(values).some((value) => value === "")) {
            setError("Complete all clinical model fields before submitting.");
            return;
        }
        if (modalities.ecg && !ecgFile) {
            setError("Choose an ECG image.");
            return;
        }
        if (modalities.audio && !audioFile) {
            setError("Choose a heart-sound WAV file.");
            return;
        }

        const formData = new FormData();
        if (modalities.metadata) {
            const featureMap = {
                age: Number(values.age),
                anaemia: Number(values.anaemia),
                creatinine_phosphokinase: Number(values.creatinine_phosphokinase),
                diabetes: Number(values.diabetes),
                ejection_fraction: Number(values.ejection_fraction),
                high_blood_pressure: Number(values.high_blood_pressure),
                platelets: Number(values.platelets),
                serum_creatinine: Number(values.serum_creatinine),
                serum_sodium: Number(values.serum_sodium),
                sex: values.gender === "Male" ? 1 : 0,
                smoking: Number(values.smoking),
                time: Number(values.time),
            };
            formData.append("clinicalFeatures", JSON.stringify(orderedFeatures.map((key) => featureMap[key])));
            formData.append("age", values.age);
            formData.append("gender", values.gender);
        }
        if (modalities.ecg) formData.append("ecgFile", ecgFile);
        if (modalities.audio) formData.append("audioFile", audioFile);

        setLoading(true);
        try {
            const response = await API.post("/predictions/run", formData, {
                headers: { "Content-Type": "multipart/form-data" },
                timeout: 10 * 60 * 1000,
            });
            setResult(response.data);
        } catch (requestError) {
            setError(requestError.response?.data?.message || requestError.message || "Prediction failed.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="overview-page">
            <div className="overview-header">
                <div>
                    <p className="overview-subtitle">AI-POWERED ASSESSMENT</p>
                    <h1>Cardiac Risk Prediction</h1>
                    <p className="overview-description">Run selected modalities through the trained Python models.</p>
                </div>
                <div className="overview-status"><span className="status-dot" /> Live AI service</div>
            </div>

            <form onSubmit={handleSubmit}>
                <div className="dashboard-card prediction-section">
                    <div className="card-heading"><div><h3>Select data modalities</h3><p>At least one modality is required.</p></div><Brain size={23} color="#7562e8" /></div>
                    <div className="modality-grid">
                        <label className={"modality-card " + (modalities.metadata ? "selected" : "")}>
                            <input type="checkbox" checked={modalities.metadata} onChange={() => toggleModality("metadata")} />
                            <FileText size={26} /><strong>Clinical metadata</strong><span>12 model inputs</span>
                        </label>
                        <label className={"modality-card " + (modalities.ecg ? "selected" : "")}>
                            <input type="checkbox" checked={modalities.ecg} onChange={() => toggleModality("ecg")} />
                            <Activity size={26} /><strong>ECG image</strong><span>PNG or JPEG</span>
                        </label>
                        <label className={"modality-card " + (modalities.audio ? "selected" : "")}>
                            <input type="checkbox" checked={modalities.audio} onChange={() => toggleModality("audio")} />
                            <Music size={26} /><strong>Heart sound</strong><span>WAV file</span>
                        </label>
                    </div>
                </div>

                {modalities.metadata && <div className="dashboard-card prediction-section">
                    <div className="card-heading"><div><h3>Clinical model inputs</h3><p>Values must match the metadata model’s training fields.</p></div><HeartPulse size={23} color="#7562e8" /></div>
                    <div className="prediction-form-grid">
                        <div className="form-field"><label>Age</label><input name="age" type="number" min="1" max="120" value={values.age} onChange={updateValue} required /></div>
                        <div className="form-field"><label>Sex</label><select name="gender" value={values.gender} onChange={updateValue} required><option value="">Select</option><option>Female</option><option>Male</option></select></div>
                        {featureFields.map((field) => <div className="form-field" key={field.key}>
                            <label>{field.label}</label>
                            {field.binary ? <select name={field.key} value={values[field.key]} onChange={updateValue} required><option value="">Select</option><option value="0">No</option><option value="1">Yes</option></select> : <input name={field.key} type="number" step="any" value={values[field.key]} onChange={updateValue} required />}
                        </div>)}
                    </div>
                </div>}

                {modalities.ecg && <div className="dashboard-card prediction-section">
                    <div className="card-heading"><div><h3>Upload ECG image</h3><p>Accepted formats: PNG, JPG, JPEG.</p></div><Image size={23} color="#7562e8" /></div>
                    <label className="upload-area"><Upload size={30} /><strong>Choose ECG image</strong><input type="file" accept=".png,.jpg,.jpeg" onChange={(event) => setEcgFile(event.target.files?.[0] || null)} />{ecgFile && <p className="selected-file">{ecgFile.name}</p>}</label>
                </div>}

                {modalities.audio && <div className="dashboard-card prediction-section">
                    <div className="card-heading"><div><h3>Upload heart-sound recording</h3><p>Accepted format: WAV.</p></div><Music size={23} color="#7562e8" /></div>
                    <label className="upload-area"><Upload size={30} /><strong>Choose WAV file</strong><input type="file" accept=".wav,audio/wav" onChange={(event) => setAudioFile(event.target.files?.[0] || null)} />{audioFile && <p className="selected-file">{audioFile.name}</p>}</label>
                </div>}

                {error && <div className="dashboard-card" role="alert" style={{ color: "#b42318", marginBottom: 16 }}>{error}</div>}
                <button className="prediction-button" type="submit" disabled={loading}>
                    {loading ? <LoaderCircle size={19} className="spin" /> : <Brain size={19} />}
                    {loading ? "Running model…" : "Run prediction and save report"}
                </button>
            </form>

            {result && <div className="dashboard-card prediction-result" aria-live="polite">
                <div className="result-heading"><HeartPulse size={25} color="#16a085" /><div><h3>{result.prediction.predictedRisk} risk</h3><p>{result.prediction.riskLabel} · {result.prediction.riskProbability.toFixed(1)}% estimated probability</p></div></div>
                <p>Report saved for patient {result.patient.patientId}. View it on the Reports page.</p>
                <ul>{Object.entries(result.prediction.details || {}).map(([name, detail]) => <li key={name}><strong>{name}:</strong> {(detail.riskProbability * 100).toFixed(1)}% estimated risk</li>)}</ul>
            </div>}

            <p className="dashboard-disclaimer">Research support only. This model output is not a confirmed diagnosis or a substitute for clinical judgment.</p>
        </div>
    );
};

export default Prediction;
