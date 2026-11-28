import { useCallback, useEffect, useState } from "react";
import { Activity, Brain, CheckCircle, Clock, Cpu, Play, RefreshCw, Server, ShieldCheck } from "lucide-react";
import API from "../services/api";
import "../styles/Dashboard.css";

const nodeInfo = [
    { key: "ecg", name: "ECG Client Node", type: "ECG images", port: 8001 },
    { key: "metadata", name: "Metadata Client Node", type: "Clinical data", port: 8002 },
    { key: "audio", name: "Audio Client Node", type: "Heart-sound audio", port: 8003 },
];

const Training = () => {
    const [status, setStatus] = useState(null);
    const [metrics, setMetrics] = useState(null);
    const [loading, setLoading] = useState(true);
    const [starting, setStarting] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const refresh = useCallback(async () => {
        try {
            const [statusResponse, metricsResponse] = await Promise.all([
                API.get("/training/status"),
                API.get("/training/metrics").catch(() => null),
            ]);
            setStatus(statusResponse.data);
            setMetrics(metricsResponse?.data?.metrics || null);
            setError("");
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not connect to the training API.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        refresh();
        const timer = window.setInterval(refresh, 3000);
        return () => window.clearInterval(timer);
    }, [refresh]);

    const startTraining = async () => {
        setStarting(true);
        setError("");
        setNotice("");
        try {
            const response = await API.post("/training/start");
            setNotice(response.data.message || "Federated training started.");
            await refresh();
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not start training.");
        } finally {
            setStarting(false);
        }
    };

    const nodes = status?.nodes || {};
    const onlineCount = Object.values(nodes).filter((node) => node.online).length;
    const trainingState = status?.status || "unknown";
    const audioCompatible = nodes.audio?.compatible === true;
    const canStart = onlineCount === 3 && audioCompatible && trainingState !== "running";
    const rows = [
        { name: "ECG", accuracy: metrics?.ecg?.multi_accuracy, secondary: metrics?.ecg?.bin_f1, label: "Binary F1" },
        { name: "Metadata", accuracy: metrics?.meta?.accuracy, secondary: metrics?.meta?.f1, label: "F1" },
        { name: "Audio", accuracy: metrics?.audio?.multi_accuracy, secondary: metrics?.audio?.bin_f1, label: "Binary F1" },
    ];

    return (
        <div className="overview-page">
            <div className="overview-header">
                <div><p className="overview-subtitle">MODEL MANAGEMENT</p><h1>Federated Learning</h1><p className="overview-description">Check client connectivity, launch training, and review the latest validation metrics.</p></div>
                <div className="overview-status"><span className="status-dot" />{loading ? "Connecting" : trainingState}</div>
            </div>

            {error && <div className="dashboard-card" role="alert" style={{ color: "#b42318", marginBottom: 16 }}>{error}</div>}
            {notice && <div className="dashboard-card" role="status" style={{ color: "#167a5b", marginBottom: 16 }}>{notice}</div>}

            <div className="stats-grid">
                <div className="stat-card"><div className="stat-top"><div className="stat-icon purple"><RefreshCw size={23} /></div></div><p>Training Status</p><h2 style={{ textTransform: "capitalize" }}>{trainingState}</h2><span className="stat-note">Reported by Python service</span></div>
                <div className="stat-card"><div className="stat-top"><div className="stat-icon green"><CheckCircle size={23} /></div></div><p>Available Client Nodes</p><h2>{loading ? "—" : onlineCount + " / 3"}</h2><span className="stat-note">Live health checks</span></div>
                <div className="stat-card"><div className="stat-top"><div className="stat-icon blue"><Brain size={23} /></div></div><p>Latest Metrics</p><h2>{metrics ? "Ready" : "—"}</h2><span className="stat-note">Saved evaluation metrics</span></div>
                <div className="stat-card"><div className="stat-top"><div className="stat-icon pink"><Activity size={23} /></div></div><p>Configured Rounds</p><h2>{status?.configured_rounds ?? "—"}</h2><span className="stat-note">Per server run</span></div>
            </div>

            <div className="dashboard-card" style={{ marginBottom: 22 }}>
                <div className="card-heading"><div><h3>Federated training control</h3><p>All three client processes must be online before training starts.</p></div><Brain size={24} color="#7562e8" /></div>
                <button className="prediction-button" type="button" disabled={!canStart || starting} onClick={startTraining}>
                    {starting || trainingState === "running" ? <RefreshCw size={18} className="spin" /> : <Play size={18} />}
                    {trainingState === "running" || starting ? "Training in progress…" : "Start federated training"}
                </button>
                <button type="button" onClick={refresh} style={{ marginLeft: 12, padding: "12px 16px", borderRadius: 9, border: "1px solid #dce2ed", background: "#fff", cursor: "pointer" }}>Refresh status</button>
                {!canStart && trainingState !== "running" && <p className="stat-note" style={{ marginTop: 12 }}>{onlineCount < 3 ? "Start the offline client nodes on ports 8001, 8002, and 8003 first." : "Restart the audio client so it loads the current feature extractor before training."}</p>}
            </div>

            <div className="dashboard-card" style={{ marginBottom: 22 }}>
                <div className="card-heading"><div><h3>Client nodes</h3><p>Live status from the Python AI service</p></div><ShieldCheck size={22} color="#16a085" /></div>
                <div className="node-grid">{nodeInfo.map((node) => {
                    const info = nodes[node.key];
                    const nodeStatus = !info?.online ? "Offline" : node.key === "audio" && !info.compatible ? "Restart required" : "Online";
                    return <div className="node-card" key={node.key}><div className="node-icon"><Cpu size={23} /></div><h4>{node.name}</h4><p>{node.type}</p><span>Port: {node.port}</span><div className="node-status"><span className={"status-dot " + (nodeStatus === "Online" ? "" : "status-offline")} />{nodeStatus}</div></div>;
                })}</div>
            </div>

            <div className="dashboard-card">
                <div className="card-heading"><div><h3>Latest validation metrics</h3><p>Metrics from the most recently completed federated server run</p></div><Clock size={21} color="#85859a" /></div>
                {metrics ? <div className="table-wrapper"><table className="training-table"><thead><tr><th>Modality</th><th>Accuracy</th><th>F1 score</th></tr></thead><tbody>{rows.map((row) => <tr key={row.name}><td>{row.name}</td><td>{Number.isFinite(Number(row.accuracy)) ? (Number(row.accuracy) * 100).toFixed(1) + "%" : "—"}</td><td>{Number.isFinite(Number(row.secondary)) ? Number(row.secondary).toFixed(3) : "—"}</td></tr>)}</tbody></table></div> : <p className="empty-state">No training metrics found. Start training after all client nodes are online.</p>}
            </div>
            {status?.log && <details className="dashboard-card" style={{ marginTop: 20 }}><summary>Latest training log</summary><pre style={{ overflowX: "auto", whiteSpace: "pre-wrap" }}>{status.log}</pre></details>}
            <p className="dashboard-disclaimer">Training only proceeds when all three local AI client services are available.</p>
        </div>
    );
};

export default Training;
