
const Prediction = require("../models/Prediction");
const Patient = require("../models/Patient");
const crypto = require("crypto");

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://127.0.0.1:8004";
const META_FEATURE_NAMES = [
    "age", "anaemia", "creatinine_phosphokinase", "diabetes",
    "ejection_fraction", "high_blood_pressure", "platelets",
    "serum_creatinine", "serum_sodium", "sex", "smoking", "time"
];

// Run an AI prediction and save its patient/report records.
const runPrediction = async (req, res) => {
    try {
        let clinicalFeatures = null;
        if (req.body.clinicalFeatures) {
            try {
                clinicalFeatures = JSON.parse(req.body.clinicalFeatures);
            } catch {
                return res.status(400).json({ success: false, message: "Clinical features must be valid JSON." });
            }
            if (!Array.isArray(clinicalFeatures) || clinicalFeatures.length !== META_FEATURE_NAMES.length) {
                return res.status(400).json({
                    success: false,
                    message: `Clinical metadata must contain ${META_FEATURE_NAMES.length} values in the documented order.`
                });
            }
        }

        const ecgFile = req.files?.ecgFile?.[0];
        const audioFile = req.files?.audioFile?.[0];
        if (!clinicalFeatures && !ecgFile && !audioFile) {
            return res.status(400).json({ success: false, message: "Select at least one modality and provide its data." });
        }

        const form = new FormData();
        if (clinicalFeatures) form.append("clinical_features", JSON.stringify(clinicalFeatures));
        if (ecgFile) {
            form.append("ecg_file", new Blob([ecgFile.buffer], { type: ecgFile.mimetype }), ecgFile.originalname);
        }
        if (audioFile) {
            form.append("audio_file", new Blob([audioFile.buffer], { type: audioFile.mimetype }), audioFile.originalname);
        }

        let aiResponse;
        try {
            aiResponse = await fetch(`${AI_SERVICE_URL}/predict`, {
                method: "POST",
                body: form,
                signal: AbortSignal.timeout(10 * 60 * 1000)
            });
        } catch (error) {
            return res.status(503).json({
                success: false,
                message: `AI service is unavailable at ${AI_SERVICE_URL}. Start AI_Service/api_server.py first.`
            });
        }

        const result = await aiResponse.json().catch(() => ({}));
        if (!aiResponse.ok) {
            return res.status(aiResponse.status).json({
                success: false,
                message: result.detail || "AI service could not complete the prediction."
            });
        }

        const age = req.body.age ? Number(req.body.age) : undefined;
        const gender = req.body.gender || undefined;
        if (age !== undefined && (!Number.isFinite(age) || age < 1 || age > 120)) {
            return res.status(400).json({ success: false, message: "Age must be between 1 and 120." });
        }

        const patientId = `PAT-${crypto.randomUUID().split("-")[0].toUpperCase()}`;
        const patient = await Patient.create({
            patientId,
            age,
            gender,
            clinicalFeatures: clinicalFeatures
                ? Object.fromEntries(META_FEATURE_NAMES.map((name, index) => [name, clinicalFeatures[index]]))
                : {},
            createdBy: req.user._id,
            status: "Processed"
        });

        const prediction = await Prediction.create({
            patient: patient._id,
            predictedRisk: result.predictedRisk,
            riskProbability: Math.round(result.riskProbability * 10000) / 100,
            riskLabel: result.riskLabel,
            modalitiesUsed: result.modalitiesUsed,
            details: result.details,
            explanation: result.explanation,
            generalizedFeedback: result.generalizedFeedback || "",
            feedbackType: result.feedbackType || "generalized-model-output",
            generatedBy: req.user._id,
            status: "Completed"
        });

        return res.status(201).json({
            success: true,
            message: "Prediction completed and report saved.",
            patient,
            prediction
        });
    } catch (error) {
        console.error("Run Prediction Error:", error);
        return res.status(500).json({ success: false, message: "Unable to run or save the prediction." });
    }
};

// GET PREDICTION HISTORY
const getPredictions = async (req, res) => {
    try {
        let filter = {};

        // Admin and read-only Viewer roles can browse all saved reports.
        // Clinicians are scoped to patients they created.
        if (req.user.role === "Clinician") {
            const patients = await Patient.find({
                createdBy: req.user._id
            }).select("_id");

            const patientIds = patients.map(patient => patient._id);

            filter = {
                patient: { $in: patientIds }
            };
        }

        const predictions = await Prediction.find(filter)
            .populate("patient")
            .populate("generatedBy", "fullName email")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: predictions.length,
            predictions
        });

    } catch (error) {
        console.error("Get Predictions Error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch prediction history."
        });
    }
};

module.exports = { getPredictions, runPrediction };
