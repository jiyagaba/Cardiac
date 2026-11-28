
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/Auth.css";
import VerifyEmail from "./VerifyEmail";
import API from "../services/api";

function LoginSignup() {
    const navigate = useNavigate();

    const [showVerification, setShowVerification] = useState(false);

    const [loginLoading, setLoginLoading] = useState(false);
    const [signupLoading, setSignupLoading] = useState(false);

    const [loginError, setLoginError] = useState("");
    const [signupError, setSignupError] = useState("");

    const [loginData, setLoginData] = useState({
        email: "",
        password: "",
    });

    const [signupData, setSignupData] = useState({
        fullName: "",
        email: "",
        password: "",
        role: "Clinician",
    });

    // Redirect an existing session to the dashboard
    useEffect(() => {
        const verifyExistingSession = async () => {
            const token = localStorage.getItem("token");

            if (!token) return;

            try {
                const response = await API.get("/auth/me");

                if (response.data.success) {
                    navigate("/overview", { replace: true });
                }
            } catch (error) {
                localStorage.removeItem("token");
                localStorage.removeItem("user");
            }
        };

        verifyExistingSession();
    }, [navigate]);

    // LOGIN
    const handleLogin = async (e) => {
        e.preventDefault();

        setLoginLoading(true);
        setLoginError("");

        try {
            const response = await API.post("/auth/login", {
                email: loginData.email,
                password: loginData.password,
            });

            if (response.data.success) {
                localStorage.setItem("token", response.data.token);

                localStorage.setItem(
                    "user",
                    JSON.stringify(response.data.user)
                );

                navigate("/overview", { replace: true });
            }
        } catch (error) {
            setLoginError(
                error.response?.data?.message ||
                "Login failed. Please check your email and password."
            );
        } finally {
            setLoginLoading(false);
        }
    };

    // SIGNUP
    const handleSignup = async (e) => {
        e.preventDefault();

        setSignupLoading(true);
        setSignupError("");

        try {
            const response = await API.post("/auth/register", {
                fullName: signupData.fullName,
                email: signupData.email,
                password: signupData.password,
                role: signupData.role,
            });

            if (response.data.success) {
                alert("OTP sent successfully! Check your email.");
                setShowVerification(true);
            }
        } catch (error) {
            setSignupError(
                error.response?.data?.message ||
                "Unable to send OTP. Please try again."
            );
        } finally {
            setSignupLoading(false);
        }
    };

    if (showVerification) {
        return (
            <VerifyEmail
                email={signupData.email}
                onBack={() => setShowVerification(false)}
            />
        );
    }

    return (
        <div className="auth-page">

            <main className="auth-container">

                {/* LOGIN SECTION */}
                <section className="auth-card" id="login-panel">
                    <h2>Welcome back</h2>

                    <p>
                        Sign in to view risk predictions and reports.
                    </p>

                    <form onSubmit={handleLogin}>
                        <label>Email</label>

                        <input
                            type="email"
                            placeholder="name@hospital.org"
                            value={loginData.email}
                            onChange={(e) => {
                                setLoginData({
                                    ...loginData,
                                    email: e.target.value,
                                });
                                setLoginError("");
                            }}
                            required
                        />

                        <label>Password</label>

                        <input
                            type="password"
                            placeholder="Password"
                            value={loginData.password}
                            onChange={(e) => {
                                setLoginData({
                                    ...loginData,
                                    password: e.target.value,
                                });
                                setLoginError("");
                            }}
                            required
                        />

                        {loginError && (
                            <p className="auth-error">{loginError}</p>
                        )}

                        <button type="submit" disabled={loginLoading}>
                            {loginLoading ? "Logging in..." : "Log in"}
                        </button>
                    </form>

                    <div className="auth-footer">
                        New here? Create an account using the Sign up button above.
                    </div>
                </section>

                {/* SIGNUP SECTION */}
                <section className="auth-card" id="signup-panel">
                    <h2>Create account</h2>

                    <p>
                        Choose your role to get the right pages.
                    </p>

                    <form onSubmit={handleSignup}>
                        <label>Full name</label>

                        <input
                            type="text"
                            placeholder="Full name"
                            value={signupData.fullName}
                            onChange={(e) => {
                                setSignupData({
                                    ...signupData,
                                    fullName: e.target.value,
                                });
                                setSignupError("");
                            }}
                            required
                        />

                        <label>Email</label>

                        <input
                            type="email"
                            placeholder="name@hospital.org"
                            value={signupData.email}
                            onChange={(e) => {
                                setSignupData({
                                    ...signupData,
                                    email: e.target.value,
                                });
                                setSignupError("");
                            }}
                            required
                        />

                        <label>Password</label>

                        <input
                            type="password"
                            placeholder="Password"
                            minLength="8"
                            value={signupData.password}
                            onChange={(e) => {
                                setSignupData({
                                    ...signupData,
                                    password: e.target.value,
                                });
                                setSignupError("");
                            }}
                            required
                        />

                        <div className="password-strength"></div>

                        <label>Role</label>

                        <select
                            value={signupData.role}
                            onChange={(e) =>
                                setSignupData({
                                    ...signupData,
                                    role: e.target.value,
                                })
                            }
                        >
                            <option value="Admin">Admin</option>
                            <option value="Clinician">Clinician</option>
                            <option value="Viewer">Viewer</option>
                        </select>

                        {signupError && (
                            <p className="auth-error">{signupError}</p>
                        )}

                        <button type="submit" disabled={signupLoading}>
                            {signupLoading ? "Sending OTP..." : "Sign up"}
                        </button>
                    </form>
                </section>

            </main>
        </div>
    );
}

export default LoginSignup;
