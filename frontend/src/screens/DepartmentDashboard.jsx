'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';

function MetricCard({ label, value, icon, color = 'primary', note }) {
    return (
        <div className="stat-card h-100">
            <div className="d-flex align-items-start justify-content-between gap-2">
                <span className="text-secondary">{label}</span>
                <i className={'bi ' + icon + ' text-' + color} aria-hidden="true" />
            </div>
            <h3 className="fw-bold my-2">{value}</h3>
            {note && <small className="text-secondary">{note}</small>}
        </div>
    );
}

function MetricGrid({ items }) {
    return <div className="row g-3">
        {items.map(item => (
            <div className="col-12 col-sm-6 col-xl-3" key={item.label}>
                <MetricCard {...item} />
            </div>
        ))}
    </div>;
}

function formatDate(value) {
    return value ? new Date(value).toLocaleString('en-GB', {
        timeZone: 'Africa/Harare'
    }) : '—';
}

function percentage(value) {
    return value == null ? '—' : Number(value).toFixed(1) + '%';
}

function duration(value) {
    return value == null ? '—' : Number(value).toFixed(1) + ' h';
}

function scrollTo(ref) {
    requestAnimationFrame(() => {
        ref.current?.scrollIntoView({
            block: 'start',
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
        });
    });
}

function Breakdown({ rows, total }) {
    return (
        <div className="d-flex flex-column gap-3">
            {rows.map(([label, count, color]) => {
                const value = Number(count || 0);
                const percent = total > 0 ? Math.min(100, value / total * 100) : 0;
                return (
                    <div key={label}>
                        <div className="d-flex justify-content-between gap-2 mb-1 small">
                            <span>{label}</span>
                            <strong>{value}</strong>
                        </div>
                        <div className="progress" style={{ height: 9 }}
                            role="progressbar" aria-label={label}
                            aria-valuemin={0} aria-valuemax={Math.max(total, 1)}
                            aria-valuenow={value}>
                            <div className={'progress-bar bg-' + color}
                                style={{ width: percent + '%' }} />
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

export default function DepartmentDashboard() {
    const { user } = useAuth();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refresh, setRefresh] = useState(0);
    const [error, setError] = useState('');
    const [emptyMessage, setEmptyMessage] = useState('');
    const [exporting, setExporting] = useState(false);
    const [exportStatus, setExportStatus] = useState(null);
    const departmentRef = useRef(null);
    const assignmentsRef = useRef(null);
    const feedbackRef = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError('');
        setEmptyMessage('');
        api.get('/tickets/department-dashboard', { signal: controller.signal })
            .then(response => {
                if (controller.signal.aborted) return;
                setData(response.data.data || null);
                setEmptyMessage(response.data.message || '');
            })
            .catch(err => {
                if (controller.signal.aborted) return;
                setData(null);
                setError(err.response?.data?.message || 'Unable to load your IT dashboard.');
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [refresh]);

    async function downloadSummary() {
        if (exporting) return;
        setExporting(true);
        setExportStatus(null);
        try {
            const response = await api.get('/tickets/department-dashboard/export', { responseType: 'blob' });
            const url = URL.createObjectURL(response.data);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = 'department-performance.csv';
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
            setExportStatus({ type: 'success', message: 'Department performance report downloaded.' });
        } catch (err) {
            let message = 'Unable to download the department report.';
            if (err.response?.data instanceof Blob) {
                try { message = JSON.parse(await err.response.data.text()).message || message; } catch {}
            }
            setExportStatus({ type: 'danger', message });
        } finally {
            setExporting(false);
            scrollTo(feedbackRef);
        }
    }

    const personal = data?.personal;
    const department = data?.department;
    const assignments = data?.my_assignments || [];

    return <>
        <div className="page-heading mb-4">
            <div>
                <h2 className="fw-bold">Welcome back, {user?.first_name || 'IT Personnel'}</h2>
                <p className="text-secondary mb-1">
                    {data?.department_name || 'IT Personnel workspace'}
                </p>
                <small className="text-secondary">
                    {data ? 'Last updated: ' + formatDate(data.generated_at) : 'Your assignments and department performance'}
                </small>
            </div>
            <button type="button" className="btn btn-outline-primary"
                disabled={loading} onClick={() => setRefresh(v => v + 1)}>
                <i className="bi bi-arrow-clockwise me-2" />{loading ? 'Refreshing...' : 'Refresh overview'}
            </button>
        </div>

        {loading ? <div className="content-card text-center p-4" role="status">
            <div className="spinner-border text-primary mb-2" />
            <p className="mb-0">Loading IT Personnel dashboard...</p>
        </div> : error ? <div className="alert alert-danger" role="alert">{error}</div>
        : !data ? <div className="alert alert-warning" role="status">
            {emptyMessage || 'No active department is assigned to your account.'}
        </div> : <>
            <div className="d-flex flex-wrap gap-2 mb-4">
                <button type="button" className="btn btn-primary" onClick={() => scrollTo(assignmentsRef)}>
                    <i className="bi bi-ticket-perforated me-2" />View my outstanding assignments
                </button>
                <button type="button" className="btn btn-outline-primary" onClick={() => scrollTo(departmentRef)}>
                    <i className="bi bi-bar-chart me-2" />View department progress
                </button>
            </div>

            <section className="mb-4" aria-labelledby="personal-performance">
                <h4 id="personal-performance" className="fw-bold mb-3">My performance</h4>
                <MetricGrid items={[
                    { label: 'Total assigned to me', value: personal.total, icon: 'bi-ticket-perforated' },
                    { label: 'My outstanding tickets', value: personal.outstanding, icon: 'bi-clock', color: 'warning' },
                    { label: 'My resolved / closed', value: personal.resolved, icon: 'bi-check-circle', color: 'success' },
                    { label: 'My flagged tickets', value: personal.flagged, icon: 'bi-flag', color: 'danger' }
                ]} />
                <div className="row g-3 mt-1">
                    <div className="col-12 col-md-6">
                        <MetricCard label="My resolution rate" value={percentage(personal.resolution_rate)}
                            icon="bi-graph-up-arrow" color="success" note="Resolved or closed, excluding cancelled tickets." />
                    </div>
                    <div className="col-12 col-md-6">
                        <MetricCard label="My average resolution time" value={duration(personal.average_resolution_hours)}
                            icon="bi-stopwatch" note="Elapsed time from submission to resolution." />
                    </div>
                </div>
            </section>

            <section className="content-card mb-4" ref={assignmentsRef} style={{ scrollMarginTop: 24 }}
                aria-labelledby="assignment-heading">
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                    <div>
                        <h5 id="assignment-heading" className="fw-bold mb-1">My outstanding assignments</h5>
                        <small className="text-secondary">
                            {assignments.length} of {personal.outstanding} outstanding.
                            Flagged tickets and higher priorities are shown first.
                        </small>
                    </div>
                    <Link className="btn btn-outline-primary" href="/tickets">Open my assignments</Link>
                </div>
                <div className="table-responsive">
                    <table className="table align-middle">
                        <thead><tr>
                            <th scope="col">Reference</th>
                            <th scope="col">Subject</th>
                            <th scope="col">Priority</th>
                            <th scope="col">Status</th>
                            <th scope="col">Age</th>
                        </tr></thead>
                        <tbody>
                        {assignments.map(ticket => (
                            <tr key={ticket.ticket_id}>
                                <td className="fw-semibold">
                                    {ticket.reference_number}
                                    {ticket.flagged && <div><span className="badge text-bg-danger">Flagged</span></div>}
                                </td>
                                <td>{ticket.title}</td>
                                <td>{ticket.priority || 'Not set'}</td>
                                <td><span className="status-pill">{ticket.status}</span></td>
                                <td>{duration(ticket.age_hours)}</td>
                            </tr>
                        ))}
                        {!assignments.length && <tr>
                            <td colSpan={5} className="text-secondary text-center py-4">
                                You have no outstanding assignments.
                            </td>
                        </tr>}
                        </tbody>
                    </table>
                </div>
            </section>

            <section ref={departmentRef} style={{ scrollMarginTop: 24 }} aria-labelledby="department-heading">
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
                    <div>
                        <h4 id="department-heading" className="fw-bold mb-1">Department performance</h4>
                        <p className="text-secondary mb-0">{data.department_name} · Aggregate statistics only</p>
                    </div>
                    <button type="button" className="btn btn-outline-primary"
                        disabled={exporting} onClick={downloadSummary}>
                        <i className="bi bi-download me-2" />{exporting ? 'Downloading...' : 'Download department report'}
                    </button>
                </div>
                {exportStatus && <div ref={feedbackRef} className={'alert alert-' + exportStatus.type}
                    role={exportStatus.type === 'danger' ? 'alert' : 'status'}>{exportStatus.message}</div>}
                <MetricGrid items={[
                    { label: 'Active IT personnel', value: data.active_technicians, icon: 'bi-people' },
                    { label: 'Total department tickets', value: department.total, icon: 'bi-ticket-perforated' },
                    { label: 'Outstanding', value: department.outstanding, icon: 'bi-clock', color: 'warning' },
                    { label: 'Resolved / closed', value: department.resolved, icon: 'bi-check-circle', color: 'success' },
                    { label: 'Flagged tickets', value: department.flagged, icon: 'bi-flag', color: 'danger',
                      note: 'Overdue or awaiting escalation review.' },
                    { label: 'Cancelled', value: department.cancelled, icon: 'bi-x-circle', color: 'secondary' },
                    { label: 'Resolution rate', value: percentage(department.resolution_rate), icon: 'bi-graph-up-arrow', color: 'success',
                      note: 'Excludes cancelled tickets.' },
                    { label: 'Average resolution time', value: duration(department.average_resolution_hours), icon: 'bi-stopwatch',
                      note: 'From original ticket submission.' }
                ]} />
                <div className="row g-3 my-3">
                    <div className="col-12 col-lg-6">
                        <div className="content-card h-100">
                            <h5 className="fw-bold mb-3">Ticket status breakdown</h5>
                            <Breakdown total={department.total} rows={[
                                ['New', department.new, 'secondary'],
                                ['Assigned', department.assigned, 'primary'],
                                ['In Progress', department.in_progress, 'info'],
                                ['Pending', department.pending, 'warning'],
                                ['Reopened', department.reopened, 'danger'],
                                ['Resolved', department.resolved_status, 'success'],
                                ['Closed', department.closed, 'success'],
                                ['Cancelled', department.cancelled, 'secondary']
                            ]} />
                        </div>
                    </div>
                    <div className="col-12 col-lg-6">
                        <div className="content-card h-100">
                            <h5 className="fw-bold mb-3">Outstanding ticket ageing</h5>
                            <Breakdown total={department.outstanding} rows={[
                                ['0–4 hours', department.age_short, 'success'],
                                ['Over 4–24 hours', department.age_medium, 'primary'],
                                ['Over 24 hours–7 days', department.age_long, 'warning'],
                                ['Over 7 days', department.age_overdue, 'danger']
                            ]} />
                            <div className="mt-4 border-top pt-3">
                                <div className="d-flex justify-content-between mb-2"><span>Overdue tickets</span><strong>{department.overdue}</strong></div>
                                <div className="d-flex justify-content-between"><span>Pending escalation requests</span><strong>{department.escalated}</strong></div>
                                <small className="d-block text-secondary mt-2">
                                    A ticket may meet both conditions but is counted only once in Flagged tickets.
                                </small>
                            </div>
                        </div>
                    </div>
                </div>
                <small className="text-secondary d-block mb-4">
                    Department figures use current ticket ownership and assignment, not historical staff attribution.
                    No colleague’s ticket details or internal notes are included in this overview.
                </small>
            </section>
        </>}
    </>;
}
