import { useEffect, useMemo, useState } from "react";
import { Activity, AlertCircle, ArrowUpRight, Brain, CheckCircle, Clock, HeartPulse, TrendingUp, Users } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell } from "recharts";
import API from "../services/api";
import "../styles/Dashboard.css";

const COLORS = { Low: "#16a085", Medium: "#f39c12", High: "#e74c3c" };

const Overview = () => {
    const [patients, setPatients] = useState([]);
    const [predictions, setPredictions] = useState([]);
    const [training, setTraining] = useState(null);
    const [metrics, setMetrics] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        Promise.all([
            API.get("/patients"),
            API.get("/predictions"),
            API.get("/training/status").catch(() => null),
            API.get("/training/metrics").catch(() => null),
        ]).then(([patientResponse, predictionResponse, trainingResponse, metricsResponse]) => {
            if (!active) return;
            setPatients(patientResponse.data.patients || []);
            setPredictions(predictionResponse.data.predictions || []);
            setTraining(trainingResponse?.data || null);
            setMetrics(metricsResponse?.data?.metrics || null);
        }).catch((requestError) => {
            if (active) setError(requestError.response?.data?.message || "Could not load dashboard data.");
        }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    const accuracy = useMemo(() => {
        if (!metrics) return null;
        const values = [
            metrics.ecg?.bin_accuracy,
            metrics.meta?.accuracy,
            metrics.audio?.bin_accuracy,
        ].filter((value) => Number.isFinite(Number(value))).map(Number);
        return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    }, [metrics]);

    const heartData = useMemo(() => {
        const days = Array.from({ length: 7 }, (_, index) => {
            const date = new Date();
            date.setHours(0, 0, 0, 0);
            date.setDate(date.getDate() - (6 - index));
            const next = new Date(date);
            next.setDate(next.getDate() + 1);
            return {
                day: date.toLocaleDateString(undefined, { weekday: "short" }),
                patients: predictions.filter((item) => {
                    const created = new Date(item.createdAt);
                    return created >= date && created < next;
                }).length,
            };
        });
        return days;
    }, [predictions]);

    const riskData = useMemo(() => ["Low", "Medium", "High"].map((risk) => ({
        name: risk + " Risk",
        value: predictions.filter((item) => item.predictedRisk === risk).length,
        color: COLORS[risk],
    })), [predictions]);

    const recentPredictions = predictions.slice(0, 4);
    const onlineNodes = training?.nodes ? Object.values(training.nodes).filter((node) => node.online).length : null;

    return (
        <div className="overview-page">
            <div className="overview-header">
                <div><p className="overview-subtitle">CARDIAC MONITORING SYSTEM</p><h1>Dashboard Overview</h1><p className="overview-description">Live patient assessments, prediction history, and training status.</p></div>
                <div className="overview-status"><span className="status-dot" />{loading ? "Loading data" : "Live dashboard"}</div>
            </div>

            {error && <div className="dashboard-card" role="alert" style={{ color: "#b42318", marginBottom: 18 }}>{error}</div>}

            <div className="stats-grid">
                <div className="stat-card"><div className="stat-top"><div className="stat-icon purple"><Users size={23} /></div></div><p>Total Patients</p><h2>{loading ? "—" : patients.length.toLocaleString()}</h2><span className="stat-note">Saved patient assessments</span></div>
                <div className="stat-card"><div className="stat-top"><div className="stat-icon pink"><HeartPulse size={23} /></div></div><p>Predictions Generated</p><h2>{loading ? "—" : predictions.length.toLocaleString()}</h2><span className="stat-note">Saved model reports</span></div>
                <div className="stat-card"><div className="stat-top"><div className="stat-icon blue"><Brain size={23} /></div></div><p>Mean Validation Accuracy</p><h2>{accuracy === null ? "—" : (accuracy * 100).toFixed(1) + "%"}</h2><span className="stat-note">{metrics ? "From latest modality metrics" : "Training metrics unavailable"}</span></div>
                <div className="stat-card"><div className="stat-top"><div className="stat-icon green"><Activity size={23} /></div></div><p>Client Nodes Online</p><h2>{onlineNodes === null ? "—" : onlineNodes + " / 3"}</h2><span className="stat-note">ECG, metadata, and audio services</span></div>
            </div>

            <div className="overview-charts">
                <div className="dashboard-card patient-chart"><div className="card-heading"><div><h3>Prediction Activity</h3><p>Saved predictions over the last seven days</p></div><span className="chart-label">Last 7 days</span></div>
                    <div className="chart-container"><ResponsiveContainer width="100%" height="100%"><AreaChart data={heartData}><defs><linearGradient id="patientGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7562e8" stopOpacity={0.3} /><stop offset="100%" stopColor="#7562e8" stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="day" axisLine={false} tickLine={false} /><YAxis allowDecimals={false} axisLine={false} tickLine={false} /><Tooltip /><Area type="monotone" dataKey="patients" stroke="#7562e8" strokeWidth={3} fill="url(#patientGradient)" /></AreaChart></ResponsiveContainer></div>
                </div>
                <div className="dashboard-card risk-chart"><div className="card-heading"><div><h3>Risk Distribution</h3><p>From saved model reports</p></div></div>
                    <div className="pie-container"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={riskData} dataKey="value" nameKey="name" innerRadius={65} outerRadius={95} paddingAngle={4}>{riskData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div>
                    <div className="risk-legend">{riskData.map((item) => <div className="legend-item" key={item.name}><span className="legend-dot" style={{ background: item.color }} /><span>{item.name}</span><strong>{item.value}</strong></div>)}</div>
                </div>
            </div>

            <div className="overview-bottom">
                <div className="dashboard-card activity-card"><div className="card-heading"><div><h3>Recent Predictions</h3><p>Latest completed assessments</p></div><Clock size={20} color="#8585a0" /></div>
                    {recentPredictions.length ? <div className="activity-list">{recentPredictions.map((item) => {
                        const Icon = item.predictedRisk === "High" ? AlertCircle : CheckCircle;
                        return <div className="activity-item" key={item._id}><div className={"activity-icon " + (item.predictedRisk === "High" ? "red" : "green")}><Icon size={19} /></div><div className="activity-info"><h4>{item.predictedRisk} risk · {Number(item.riskProbability).toFixed(1)}%</h4><p>{item.patient?.patientId || "Patient assessment"} · {(item.modalitiesUsed || []).join(", ")}</p><span>{new Date(item.createdAt).toLocaleString()}</span></div><ArrowUpRight size={17} className="activity-arrow" /></div>;
                    })}</div> : <p className="empty-state">No predictions have been saved yet.</p>}
                </div>
                <div className="dashboard-card training-card"><div className="card-heading"><div><h3>Federated Learning</h3><p>Live training service status</p></div><Brain size={21} color="#7562e8" /></div>
                    <div className="training-highlight"><span>Training Status</span><strong>{training?.status || "Unavailable"}</strong></div>
                    <div className="training-details"><div><span>Online Nodes</span><strong>{onlineNodes === null ? "Unavailable" : onlineNodes + " / 3"}</strong></div><div><span>Saved Metrics</span><strong>{metrics ? "Available" : "Not available"}</strong></div></div>
                    <div className="privacy-note"><CheckCircle size={17} />Client health is checked from the Python AI service.</div>
                </div>
            </div>
            <p className="dashboard-disclaimer">Values come from saved application records and the latest training metrics. Model outputs are not confirmed medical diagnoses.</p>
        </div>
    );
};

export default Overview;
