
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
    HeartPulse,
    LayoutDashboard,
    Brain,
    Activity,
    FileText,
    Menu,
    X,
    LogOut,
    PanelLeftClose,
    PanelLeftOpen,
} from "lucide-react";

import "../styles/Navbar.css";

const Navbar = () => {
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);

    const location = useLocation();
    const navigate = useNavigate();

    const token = localStorage.getItem("token");
    let user = null;
    try {
        user = JSON.parse(localStorage.getItem("user") || "null");
    } catch {
        user = null;
    }

    const allLinks = [
        { name: "Overview", path: "/overview", icon: LayoutDashboard },
        { name: "Training", path: "/training", icon: Brain },
        { name: "Prediction", path: "/prediction", icon: Activity },
        { name: "Reports", path: "/report", icon: FileText },
    ];
    const links = allLinks.filter((link) => {
        if (link.path === "/training") return user?.role === "Admin";
        if (link.path === "/prediction") return ["Admin", "Clinician"].includes(user?.role);
        if (link.path === "/report") return ["Admin", "Clinician", "Viewer"].includes(user?.role);
        return true;
    });

    const logout = () => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        navigate("/", { replace: true });
    };

    const closeMobile = () => setMobileOpen(false);

    return (
        <>
            {/* TOP HEADER */}
            <header className="app-topbar">
                <div className="topbar-left">
                    <button
                        className="sidebar-toggle"
                        onClick={() => setCollapsed(!collapsed)}
                        aria-label="Collapse or expand sidebar"
                    >
                        {collapsed
                            ? <PanelLeftOpen size={21} />
                            : <PanelLeftClose size={21} />
                        }
                    </button>

                    <Link
                        to={token ? "/overview" : "/"}
                        className="topbar-brand"
                    >
                        <HeartPulse size={26} />
                        <span>FL Cardiac Dashboard</span>
                    </Link>
                </div>

                <div className="topbar-actions">
                    {token ? (
                        <>
                            <span className="topbar-user">
                                {user?.fullName || "User"}
                            </span>

                            <button className="topbar-logout" onClick={logout}>
                                <LogOut size={16} />
                                Logout
                            </button>
                        </>
                    ) : (
                        <>
                            <Link to="/#login-panel" className="topbar-login">
                                Login
                            </Link>

                            <Link to="/#signup-panel" className="topbar-signup">
                                Sign up
                            </Link>
                        </>
                    )}
                </div>

                <button
                    className="mobile-sidebar-toggle"
                    onClick={() => setMobileOpen(!mobileOpen)}
                    aria-label="Open navigation"
                >
                    {mobileOpen ? <X /> : <Menu />}
                </button>
            </header>

            {/* LEFT SIDEBAR */}
            <aside
                className={`app-sidebar ${collapsed ? "sidebar-collapsed" : ""} ${
                    mobileOpen ? "sidebar-mobile-open" : ""
                }`}
            >
                <div className="sidebar-heading">
                    {!collapsed && <span>MAIN MENU</span>}
                </div>

                <nav className="sidebar-navigation">
                    {links.map((link) => {
                        const Icon = link.icon;
                        const active = location.pathname === link.path;

                        return (
                            <Link
                                key={link.path}
                                to={link.path}
                                onClick={closeMobile}
                                className={`sidebar-link ${active ? "sidebar-active" : ""}`}
                                title={collapsed ? link.name : ""}
                            >
                                <Icon size={20} />
                                {!collapsed && <span>{link.name}</span>}
                            </Link>
                        );
                    })}
                </nav>

                <div className="sidebar-bottom">
                    {!collapsed && (
                        <div className="sidebar-project-info">
                            <HeartPulse size={20} />
                            <span>Cardiac Research System</span>
                        </div>
                    )}
                </div>
            </aside>

            {mobileOpen && (
                <div
                    className="sidebar-overlay"
                    onClick={closeMobile}
                />
            )}
        </>
    );
};

export default Navbar;
