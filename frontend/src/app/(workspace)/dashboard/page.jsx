'use client';

import { useEffect, useRef, useState } from 'react';
import Dashboard from '../../../screens/Dashboard';
import DepartmentDashboard from '../../../screens/DepartmentDashboard';
import ManagementDashboard from '../../../screens/ManagementDashboard';
import { useAuth } from '../../../context/AuthContext';

function ServiceAdministratorOverview() {
    const [reporting, setReporting] = useState(false);
    const target = useRef(null);
    const clicked = useRef(false);

    useEffect(() => {
        if (clicked.current) {
            target.current?.scrollIntoView({
                block: 'start',
                behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
            });
        }
    }, [reporting]);

    function changeView(value) {
        clicked.current = true;
        setReporting(value);
    }

    return <div ref={target} style={{ scrollMarginTop: 24 }}>
        {reporting ? <ManagementDashboard onBack={() => changeView(false)} /> : <>
            <div className="d-flex justify-content-end mb-3">
                <button type="button" className="btn btn-outline-primary" onClick={() => changeView(true)}>
                    <i className="bi bi-bar-chart me-2" />Performance reports
                </button>
            </div>
            <Dashboard />
        </>}
    </div>;
}

export default function DashboardPage() {
    const { user } = useAuth();
    const role = user?.active_role || user?.role_name;
    const key = String(user?.user_id || '') + ':' + String(role || '');
    if (!user) return null;
    if (role === 'IT Personnel') return <DepartmentDashboard key={key} />;
    if (['IT Department Manager','Head of IT'].includes(role)) return <ManagementDashboard key={key} />;
    if (role === 'Service Administrator') return <ServiceAdministratorOverview key={key} />;
    return <Dashboard key={key} />;
}
