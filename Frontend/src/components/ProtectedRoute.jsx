
import { useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import API from "../services/api";

const ProtectedRoute = ({ allowedRoles }) => {
    const [loading, setLoading] = useState(true);
    const [authenticated, setAuthenticated] = useState(false);
    const [user, setUser] = useState(null);

    useEffect(() => {
        const verifySession = async () => {
            const token = localStorage.getItem("token");

            if (!token) {
                setLoading(false);
                return;
            }

            try {
                const response = await API.get("/auth/me");

                if (response.data.success) {
                    setUser(response.data.user);
                    setAuthenticated(true);
                }
            } catch (error) {
                localStorage.removeItem("token");
                localStorage.removeItem("user");
                setAuthenticated(false);
            } finally {
                setLoading(false);
            }
        };

        verifySession();
    }, []);

    if (loading) {
        return <div>Verifying login session...</div>;
    }

    if (!authenticated) {
        return <Navigate to="/" replace />;
    }

    if (
        allowedRoles &&
        !allowedRoles.includes(user?.role)
    ) {
        return <Navigate to="/overview" replace />;
    }

    return <Outlet />;
};

export default ProtectedRoute;
