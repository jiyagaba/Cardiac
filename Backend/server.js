
const express = require("express");
const cors = require("cors");
const path = require("path");
const { spawn } = require("child_process");
require("dotenv").config();

const connectDB = require("./config/db");

const app = express();

// Middleware
app.use(cors({
    origin: "http://localhost:5173"
}));

app.use(express.json());

// Authentication routes
const authRoutes = require("./routes/authRoutes");
app.use("/api/auth", authRoutes);


// Patient routes
const patientRoutes = require("./routes/patientRoutes");
app.use("/api/patients", patientRoutes);


const predictionRoutes = require("./routes/predictionRoutes");
app.use("/api/predictions", predictionRoutes);

const trainingRoutes = require("./routes/trainingRoutes");
app.use("/api/training", trainingRoutes);

// Home route
app.get("/", (req, res) => {
    res.json({
        message: "FL Cardiac Dashboard Backend is running!"
    });
});

// Health check
app.get("/api/health", (req, res) => {
    res.json({
        status: "Healthy",
        server: "Node.js + Express",
        database: "MongoDB"
    });
});

// Start server after database connection
const PORT = process.env.PORT || 5000;
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://127.0.0.1:8004";
const AI_SERVICE_DIR = path.resolve(__dirname, "../AI_Service");
let aiServiceProcess = null;

const ensureAIService = async () => {
    if (process.env.AI_SERVICE_AUTOSTART === "false" || process.env.AI_SERVICE_URL) return;

    try {
        const response = await fetch(`${AI_SERVICE_URL}/health`, {
            signal: AbortSignal.timeout(1000)
        });
        if (response.ok) return;
    } catch {
        // Start the bundled service if nothing is listening on the local URL.
    }

    if (
        aiServiceProcess &&
        aiServiceProcess.exitCode === null &&
        aiServiceProcess.signalCode === null
    ) return;

    const pythonCommand = process.env.PYTHON_EXECUTABLE || "py";
    aiServiceProcess = spawn(
        pythonCommand,
        ["-m", "uvicorn", "api_server:app", "--host", "127.0.0.1", "--port", "8004"],
        {
            cwd: AI_SERVICE_DIR,
            detached: true,
            windowsHide: true,
            stdio: "ignore"
        }
    );
    aiServiceProcess.on("error", (error) => {
        console.error("Could not start the Python AI service:", error.message);
    });
    aiServiceProcess.unref();

    console.log("Starting Python AI service on http://127.0.0.1:8004");
};

const startServer = async () => {
    await connectDB();

    app.listen(PORT, () => {
        console.log(`Server running at http://localhost:${PORT}`);
        ensureAIService().catch((error) => {
            console.error("AI service startup check failed:", error.message);
        });
        const aiServiceMonitor = setInterval(() => {
            ensureAIService().catch((error) => {
                console.error("AI service health check failed:", error.message);
            });
        }, 10000);
        aiServiceMonitor.unref();
    });
};

startServer();
