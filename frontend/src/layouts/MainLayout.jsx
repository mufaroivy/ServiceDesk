import {
    NavLink,
    Outlet,
    useNavigate
} from 'react-router-dom'

import { useAuth } from '../context/AuthContext'

export default function MainLayout() {

    const { user, logout } = useAuth()
    const navigate = useNavigate()

    const links = [
        {
            label: 'Overview',
            path: '/dashboard',
            icon: 'bi-grid-1x2'
        },
        {
            label: 'Tickets',
            path: '/tickets',
            icon: 'bi-ticket-perforated'
        },
        {
            label: 'Help Centre',
            path: '/help-centre',
            icon: 'bi-question-circle'
        }
    ]

    if ([
        'Requester',
        'Service Administrator'
    ].includes(user.role_name)) {

        links.splice(2, 0, {
            label: 'New ticket',
            path: '/tickets/new',
            icon: 'bi-plus-circle'
        })
    }

    function handleLogout() {

        logout()

        navigate('/login')
    }

    return (
        <div className="app-layout">

            <aside className="sidebar">

                <div className="sidebar-brand">

                    <i className="bi bi-headset"></i>

                    <span>Service Desk</span>

                </div>

                <div className="sidebar-label">
                    WORKSPACE
                </div>

                <nav className="sidebar-nav">

                    {links.map(link => (

                        <NavLink
                            key={link.path}
                            to={link.path}
                            end
                            className={({ isActive }) =>
                                `sidebar-link ${isActive
                                    ? 'active'
                                    : ''}`
                            }
                        >

                            <i className={`bi ${link.icon}`}></i>

                            <span>{link.label}</span>

                        </NavLink>

                    ))}

                </nav>

                <div className="sidebar-footer">

                    <div className="fw-semibold">

                        {user.first_name} {user.last_name}

                    </div>

                    <small>{user.role_name}</small>

                    <button
                        className="sidebar-logout"
                        onClick={handleLogout}
                    >

                        <i className="bi bi-box-arrow-right"></i>

                        Sign out

                    </button>

                </div>

            </aside>

            <div className="main-workspace">

                <header className="topbar">

                    <span>IT Service Management</span>

                    <div className="d-flex align-items-center gap-2">

                        <i className="bi bi-person-circle fs-4"></i>

                        <span>{user.first_name}</span>

                    </div>

                </header>

                <main className="page-content">

                    <Outlet />

                </main>

            </div>

        </div>
    )
}
