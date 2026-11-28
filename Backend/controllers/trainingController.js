const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://127.0.0.1:8004";

async function forwardAI(path, options = {}) {
    let response;
    try {
        response = await fetch(`${AI_SERVICE_URL}${path}`, {
            ...options,
            signal: AbortSignal.timeout(15000)
        });
    } catch {
        const error = new Error(`AI service is unavailable at ${AI_SERVICE_URL}.`);
        error.statusCode = 503;
        throw error;
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const error = new Error(data.detail || "AI service request failed.");
        error.statusCode = response.status;
        throw error;
    }
    return data;
}

const getTrainingStatus = async (req, res) => {
    try {
        const data = await forwardAI("/training/status");
        return res.json({ success: true, ...data });
    } catch (error) {
        return res.status(error.statusCode || 500).json({ success: false, message: error.message });
    }
};

const getTrainingMetrics = async (req, res) => {
    try {
        const metrics = await forwardAI("/training/metrics");
        return res.json({ success: true, metrics });
    } catch (error) {
        return res.status(error.statusCode || 500).json({ success: false, message: error.message });
    }
};

const startTraining = async (req, res) => {
    try {
        const data = await forwardAI("/training/start", { method: "POST" });
        return res.status(202).json(data);
    } catch (error) {
        return res.status(error.statusCode || 500).json({ success: false, message: error.message });
    }
};

module.exports = { getTrainingStatus, getTrainingMetrics, startTraining };
