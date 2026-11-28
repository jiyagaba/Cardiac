
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import LoginSignup from "./pages/LoginSignup";
import Overview from "./pages/Overview";
import Training from "./pages/Training";
import Prediction from "./pages/Prediction";
import Report from "./pages/Report";

import ProtectedRoute from "./components/ProtectedRoute";
import DashboardLayout from "./layouts/DashboardLayout";
import Navbar from "./components/Navbar";

function App() {
    return (
        <BrowserRouter>
            <Navbar />

            <Routes>
                <Route path="/" element={<LoginSignup />} />

                <Route element={<ProtectedRoute />}>
                    <Route element={<DashboardLayout />}>

                        <Route path="/overview" element={<Overview />} />

                        <Route element={<ProtectedRoute allowedRoles={["Admin"]} />}>
                            <Route path="/training" element={<Training />} />
                        </Route>

                        <Route element={
                            <ProtectedRoute allowedRoles={["Admin", "Clinician"]} />
                        }>
                            <Route path="/prediction" element={<Prediction />} />
                        </Route>

                        <Route element={<ProtectedRoute allowedRoles={["Admin", "Clinician", "Viewer"]} />}>
                            <Route path="/report" element={<Report />} />
                        </Route>

                    </Route>
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </BrowserRouter>
    );
}

export default App;
