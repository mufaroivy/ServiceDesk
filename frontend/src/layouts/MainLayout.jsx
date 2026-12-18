'use client';

import { useState } from 'react';
import Link from 'next/link';

import {
    usePathname,
    useRouter
} from 'next/navigation';

import { useAuth } from '../context/AuthContext';

export default function MainLayout({ children }) {

    const {
        user,
        logout,
        switchRole
    } = useAuth();

    const router = useRouter();
    const pathname = usePathname();

    const [switching, setSwitching] = useState(false);
    const [error, setError] = useState('');

    if (!user) {
        return null;
    }

    const activeRole = user.active_role || user.role_name;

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
        },
        {
            label: 'My Profile',
            path: '/profile',
            icon: 'bi-person-circle'
        }
    ];

    // Ticket submission permissions

    if ([
        'Requester',
        'Service Administrator'
    ].includes(activeRole)) {

        links.splice(2, 0, {
            label: 'New ticket',
            path: '/tickets/new',
            icon: 'bi-plus-circle'
        });

    }

    // Administrative navigation permissions

    if ([
        'Super Administrator',
        'Service Administrator'
    ].includes(activeRole)) {

        links.push({
            label: 'Audit Trail',
            path: '/audit-trail',
            icon: 'bi-clipboard-data'
        });

        links.push({
            label: 'User Management',
            path: '/user-management',
            icon: 'bi-people'
        });

    }

    async function handleRoleSwitch(event) {

        setError('');
        setSwitching(true);

        try {

            await switchRole(event.target.value);

            router.replace('/dashboard');

        } catch (error) {

            setError(
                error.response?.data?.message ||
                'Unable to switch role'
            );

        } finally {

            setSwitching(false);

        }
    }

    function handleLogout() {

        logout();

        router.replace('/login');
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

                        <Link
                            key={link.path}
                            href={link.path}
                            className={
                                `sidebar-link ${
                                    pathname === link.path
                                        ? 'active'
                                        : ''
                                }`
                            }
                        >

                            <i className={`bi ${link.icon}`}></i>

                            <span>{link.label}</span>

                        </Link>

                    ))}

                </nav>

                <div className="sidebar-footer">

                    <div className="fw-semibold">

                        {user.first_name} {user.last_name}

                    </div>

                    <small>{activeRole}</small>

                    {user.roles?.length > 1 && (

                        <div className="mt-3">

                            <label
                                className="small mb-2"
                                htmlFor="active-role"
                            >
                                Switch role
                            </label>

                            <select
                                id="active-role"
                                className="form-select form-select-sm"
                                value={activeRole}
                                onChange={handleRoleSwitch}
                                disabled={switching}
                            >

                                {user.roles.map(role => (

                                    <option
                                        key={role}
                                        value={role}
                                    >
                                        {role}
                                    </option>

                                ))}

                            </select>

                        </div>

                    )}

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

                    <Link
                        href="/profile"
                        className="d-flex align-items-center gap-2 text-decoration-none text-reset"
                    >

                        <i className="bi bi-person-circle fs-4"></i>

                        <span>{user.first_name}</span>

                    </Link>

                </header>

                <main
                    className="page-content"
                    key={activeRole}
                >

                    {error && (

                        <div className="alert alert-danger">

                            {error}

                        </div>

                    )}

                    {children}

                    <footer className="text-center text-secondary small mt-5 pb-3">

                        © 2026 Mufaro Muzunze. All rights reserved.

                    </footer>

                </main>

            </div>

        </div>

    );
}