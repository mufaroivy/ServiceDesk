'use client';

import { useEffect, useRef, useState } from 'react';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';

const EMPTY = { department_id: '', from: '', to: '' };
const CSV_TYPES = {
    departments: 'Department performance',
    technicians: 'Technician performance',
    sla: 'SLA and ageing'
};
function time(value) { return value == null ? '—' : Number(value).toFixed(1) + ' h'; }
function pct(value) { return value == null ? '—' : Number(value).toFixed(1) + '%'; }
function stamp(value) {
    return value ? new Date(value).toLocaleString('en-GB', { timeZone: 'Africa/Harare' }) : '—';
}
function scrollTo(ref) {
    requestAnimationFrame(() => ref.current?.scrollIntoView({
        block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    }));
}
function Metric({ label, value, icon, color = 'primary', note }) {
    return <div className="col-12 col-sm-6 col-xl-3">
        <div className="stat-card h-100">
            <div className="d-flex justify-content-between align-items-start gap-2">
                <span className="text-secondary">{label}</span>
                <i className={'bi ' + icon + ' text-' + color} aria-hidden="true" />
            </div>
            <h3 className="fw-bold my-2">{value}</h3>
            {note && <small className="text-secondary">{note}</small>}
        </div>
    </div>;
}
function Bars({ rows, total }) {
    return <div className="d-flex flex-column gap-3">
        {rows.map(([label, count, color]) => {
            const value = Number(count || 0);
            return <div key={label}>
                <div className="d-flex justify-content-between mb-1 small">
                    <span>{label}</span><strong>{value}</strong>
                </div>
                <div className="progress" style={{ height: 10 }} role="progressbar"
                    aria-label={label} aria-valuemin={0} aria-valuemax={Math.max(Number(total),1)}
                    aria-valuenow={value}>
                    <div className={'progress-bar bg-' + color} style={{
                        width: (total ? Math.min(value / Number(total) * 100, 100) : 0) + '%'
                    }} />
                </div>
            </div>;
        })}
    </div>;
}
function AgingBars({ metrics, resolved = false }) {
    return <Bars total={resolved ? metrics.resolved_with_time : metrics.outstanding} rows={[
        ['0–4 hours', resolved ? metrics.resolved_short : metrics.age_short, 'success'],
        ['Over 4–24 hours', resolved ? metrics.resolved_medium : metrics.age_medium, 'primary'],
        ['Over 24 hours–7 days', resolved ? metrics.resolved_long : metrics.age_long, 'warning'],
        ['Over 7 days', resolved ? metrics.resolved_overdue : metrics.age_overdue, 'danger']
    ]} />;
}

export default function ManagementDashboard({ onBack }) {
    const { user } = useAuth();
    const activeRole = user?.active_role || user?.role_name;
    const [draft, setDraft] = useState({ ...EMPTY });
    const [applied, setApplied] = useState({ ...EMPTY });
    const [data, setData] = useState(null);
    const [options, setOptions] = useState([]);
    const [refresh, setRefresh] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [validation, setValidation] = useState('');
    const [exporting, setExporting] = useState('');
    const [exportFeedback, setExportFeedback] = useState(null);
    const [search, setSearch] = useState('');
    const [sort, setSort] = useState('name');
    const resultsRef = useRef(null);
    const departmentsRef = useRef(null);
    const techniciansRef = useRef(null);
    const slaRef = useRef(null);
    const feedbackRef = useRef(null);
    const scrollAfterFetch = useRef(false);
    const exportAbort = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError('');
        setExportFeedback(null);
        api.get('/tickets/management-dashboard', { params: applied, signal: controller.signal })
            .then(response => {
                if (controller.signal.aborted) return;
                setData(response.data.data);
                setOptions(response.data.data.department_options || []);
            })
            .catch(err => {
                if (controller.signal.aborted) return;
                setData(null);
                setError(err.response?.data?.message || 'Unable to load management dashboard.');
            })
            .finally(() => {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            });
        return () => controller.abort();
    }, [applied, refresh]);

    useEffect(() => {
        if (!loading && scrollAfterFetch.current) {
            scrollAfterFetch.current = false;
            scrollTo(resultsRef);
        }
    }, [loading, data, error]);

    useEffect(() => () => exportAbort.current?.abort(), []);

    function applyFilters(event) {
        event.preventDefault();
        if (loading || exporting) return;
        if (draft.from && draft.to && draft.from > draft.to) {
            setValidation('From date must not be after To date.');
            return;
        }
        setValidation('');
        scrollAfterFetch.current = true;
        setData(null);
        setLoading(true);
        setApplied({ ...draft });
    }

    function resetFilters() {
        if (loading || exporting) return;
        setValidation('');
        setDraft({ ...EMPTY });
        scrollAfterFetch.current = true;
        setData(null);
        setLoading(true);
        setApplied({ ...EMPTY });
    }

    function focusDepartment(id) {
        if (loading || exporting) return;
        const next = { ...applied, department_id: String(id) };
        setDraft(next);
        setValidation('');
        scrollAfterFetch.current = true;
        setData(null);
        setLoading(true);
        setApplied(next);
    }

    async function exportReport(kind) {
        if (exporting || loading || !data) return;
        const controller = new AbortController();
        exportAbort.current = controller;
        setExporting(kind);
        setExportFeedback(null);
        try {
            const response = await api.get('/tickets/management-dashboard/export', {
                params: { ...applied, report: kind }, responseType: 'blob', signal: controller.signal
            });
            if (controller.signal.aborted) return;
            const url = URL.createObjectURL(response.data);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'management-' + kind + '.csv';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
            setExportFeedback({ type: 'success', message: CSV_TYPES[kind] + ' report downloaded.' });
        } catch(err) {
            if (controller.signal.aborted) return;
            let message = 'Unable to download report.';
            if (err.response?.data instanceof Blob) {
                try { message = JSON.parse(await err.response.data.text()).message || message; } catch {}
            }
            setExportFeedback({ type: 'danger', message });
        } finally {
            if (!controller.signal.aborted) {
                setExporting('');
                scrollTo(feedbackRef);
            }
        }
    }

    const overall = data?.overall;
    const scopeName = applied.department_id
        ? options.find(d => String(d.department_id) === applied.department_id)?.department_name || 'Selected department'
        : 'All departments and Service Desk intake queue';
    const shownTechnicians = (data?.technicians || []).filter(t =>
        (t.technician_name + ' ' + (t.department_name || '')).toLowerCase().includes(search.trim().toLowerCase())
    ).sort((a,b) => {
        if (sort === 'outstanding') return b.metrics.outstanding - a.metrics.outstanding || a.technician_name.localeCompare(b.technician_name);
        if (sort === 'resolved') return b.metrics.resolved - a.metrics.resolved || a.technician_name.localeCompare(b.technician_name);
        if (sort === 'flagged') return b.metrics.flagged - a.metrics.flagged || a.technician_name.localeCompare(b.technician_name);
        return (a.department_name || '').localeCompare(b.department_name || '') || a.technician_name.localeCompare(b.technician_name);
    });

    return <>
        <div className="page-heading mb-4">
            <div>
                <h2 className="fw-bold">Welcome{user?.first_name ? `, ${user.first_name}` : ''}</h2>
                <p className="text-secondary mb-1">{activeRole} · IT management overview</p>
                <small className="text-secondary">{data ? 'Last updated: ' + stamp(data.generated_at) : 'Department and SLA performance'}</small>
            </div>
            <div className="d-flex flex-wrap gap-2">
                {onBack && <button type="button" className="btn btn-outline-secondary" onClick={onBack}>
                    <i className="bi bi-arrow-left me-2" />Service Desk overview
                </button>}
                <button type="button" className="btn btn-outline-primary" disabled={loading || !!exporting}
                    onClick={() => { setLoading(true); setRefresh(v=>v+1); }}>
                    <i className="bi bi-arrow-clockwise me-2" />{loading ? 'Loading...' : 'Refresh'}
                </button>
            </div>
        </div>

        <form className="content-card mb-4" onSubmit={applyFilters}>
            <h5 className="fw-bold mb-3">Report filters</h5>
            <div className="row g-3 align-items-end">
                <div className="col-12 col-lg-4">
                    <label className="form-label" htmlFor="mgmt-department">Department</label>
                    <select id="mgmt-department" className="form-select" value={draft.department_id}
                        onChange={event => setDraft(p=>({...p,department_id:event.target.value}))}>
                        <option value="">All departments</option>
                        {options.map(d => <option key={d.department_id} value={String(d.department_id)}>
                            {d.department_name}{d.is_active ? '' : ' (inactive)'}
                        </option>)}
                    </select>
                </div>
                <div className="col-12 col-sm-6 col-lg-3">
                    <label className="form-label" htmlFor="mgmt-from">Submitted from</label>
                    <input type="date" id="mgmt-from" className="form-control" value={draft.from}
                        onChange={event=>setDraft(p=>({...p,from:event.target.value}))} />
                </div>
                <div className="col-12 col-sm-6 col-lg-3">
                    <label className="form-label" htmlFor="mgmt-to">Submitted through</label>
                    <input type="date" id="mgmt-to" className="form-control" value={draft.to}
                        onChange={event=>setDraft(p=>({...p,to:event.target.value}))} />
                </div>
                <div className="col-12 col-lg-2 d-flex gap-2 flex-wrap">
                    <button className="btn btn-primary" type="submit" disabled={loading || !!exporting}>Apply</button>
                    <button className="btn btn-outline-secondary" type="button" disabled={loading || !!exporting}
                        onClick={resetFilters}>Reset</button>
                </div>
            </div>
            <small className="text-secondary d-block mt-2">Dates filter ticket submissions, inclusive, using Harare time. All figures reflect current status and assignment.</small>
            {validation && <div className="alert alert-danger mt-3 mb-0" role="alert">{validation}</div>}
        </form>

        <div ref={resultsRef} style={{ scrollMarginTop: 24 }}>
            {loading ? <div className="content-card text-center py-4" role="status">
                <div className="spinner-border text-primary mb-2" /><p className="mb-0">Loading performance reports...</p>
            </div> : error ? <div role="alert" className="alert alert-danger">{error}</div>
            : data && <>
                <div className="d-flex flex-wrap justify-content-between gap-2 align-items-center mb-3">
                    <div>
                        <h4 className="fw-bold mb-1">Performance summary</h4>
                        <p className="text-secondary mb-0">{scopeName} · {applied.from || 'All earlier dates'} to {applied.to || 'Today'}</p>
                    </div>
                    <div className="d-flex flex-wrap gap-2">
                        <button className="btn btn-outline-primary" type="button" onClick={()=>scrollTo(departmentsRef)}>Departments</button>
                        <button className="btn btn-outline-primary" type="button" onClick={()=>scrollTo(techniciansRef)}>Technicians</button>
                        <button className="btn btn-outline-primary" type="button" onClick={()=>scrollTo(slaRef)}>SLA reports</button>
                    </div>
                </div>
                <div className="row g-3 mb-4">
                    <Metric label="Total submitted tickets" value={overall.total} icon="bi-ticket-perforated" />
                    <Metric label="Outstanding" value={overall.outstanding} icon="bi-clock" color="warning" />
                    <Metric label="Resolved / closed" value={overall.resolved} icon="bi-check-circle" color="success" />
                    <Metric label="Distinct flagged tickets" value={overall.flagged} icon="bi-flag" color="danger" />
                    <Metric label="Active IT personnel" value={data.active_technicians} icon="bi-people" note="Current staff in selected scope." />
                    <Metric label="Resolution rate" value={pct(overall.resolution_rate)} icon="bi-graph-up-arrow" color="success" note="Excludes cancelled tickets." />
                    <Metric label="Average resolution time" value={time(overall.average_resolution_hours)} icon="bi-stopwatch" />
                    <Metric label="Average first response" value={time(overall.average_first_response_hours)} icon="bi-chat-dots"
                        note={overall.first_response_count + ' tickets with recorded response time.'} />
                </div>
                <div className="row g-3 mb-4">
                    <div className="col-12 col-lg-7">
                        <div className="content-card h-100">
                            <h5 className="fw-bold mb-3">Ticket status breakdown</h5>
                            <Bars total={overall.total} rows={[
                                ['New',overall.new,'secondary'], ['Assigned',overall.assigned,'primary'],
                                ['In Progress',overall.in_progress,'info'], ['Pending',overall.pending,'warning'],
                                ['Reopened',overall.reopened,'danger'], ['Resolved',overall.resolved_status,'success'],
                                ['Closed',overall.closed,'success'], ['Cancelled',overall.cancelled,'secondary']
                            ]} />
                        </div>
                    </div>
                    <div className="col-12 col-lg-5">
                        <div className="content-card h-100">
                            <h5 className="fw-bold mb-3">Work requiring attention</h5>
                            {[
                                ['New tickets in intake queue',overall.new_queue],
                                ['Outstanding without assigned technician',overall.unassigned_outstanding],
                                ['Outstanding over 7 days',overall.overdue],
                                ['Outstanding awaiting escalation review',overall.escalated],
                                ['Outstanding without recorded first response',overall.unresponded_outstanding],
                                ['Cancelled tickets',overall.cancelled]
                            ].map(([label,value]) => <div key={label} className="d-flex justify-content-between gap-3 border-bottom py-2">
                                <span>{label}</span><strong>{value}</strong>
                            </div>)}
                            <small className="text-secondary d-block mt-3">Counts follow the applied filters. Outstanding tickets can appear in multiple attention categories.</small>
                        </div>
                    </div>
                </div>
                <div ref={feedbackRef} style={{ scrollMarginTop: 24 }}>
                    {exportFeedback && <div className={'alert alert-' + exportFeedback.type} role={exportFeedback.type === 'danger' ? 'alert' : 'status'}>
                        {exportFeedback.message}
                    </div>}
                </div>

                <section ref={departmentsRef} className="content-card mb-4" style={{ scrollMarginTop: 24 }} aria-labelledby="mgmt-depts">
                    <div className="d-flex flex-wrap align-items-center justify-content-between mb-3 gap-2">
                        <div>
                            <h5 id="mgmt-depts" className="fw-bold mb-1">Department performance</h5>
                            <small className="text-secondary">Current ownership of tickets, including departments with no tickets.</small>
                        </div>
                        <button className="btn btn-outline-primary" type="button" disabled={!!exporting}
                            onClick={()=>exportReport('departments')}>
                            <i className="bi bi-download me-2" />{exporting==='departments'?'Downloading...':'Download department report'}
                        </button>
                    </div>
                    <div className="table-responsive">
                        <table className="table align-middle">
                            <thead><tr>
                                {['Department','Staff','Total','Outstanding','Resolved','Flagged','Resolution rate','Avg. resolution','Action'].map(label=><th scope="col" key={label}>{label}</th>)}
                            </tr></thead>
                            <tbody>
                                {data.departments.map(d=><tr key={d.department_id}>
                                    <td className="fw-semibold">{d.department_name}{!d.is_active && <div><span className="badge text-bg-secondary">Inactive</span></div>}</td>
                                    <td>{d.active_technicians}</td><td>{d.metrics.total}</td><td>{d.metrics.outstanding}</td>
                                    <td>{d.metrics.resolved}</td><td>{d.metrics.flagged}</td>
                                    <td>{pct(d.metrics.resolution_rate)}</td><td>{time(d.metrics.average_resolution_hours)}</td>
                                    <td><button className="btn btn-sm btn-outline-primary" type="button"
                                        disabled={!!exporting || applied.department_id===String(d.department_id)}
                                        onClick={()=>focusDepartment(d.department_id)}>View performance</button></td>
                                </tr>)}
                                {!data.departments.length && <tr><td colSpan={9}>No departments available.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                    {!applied.department_id && <small className="text-secondary">Overall total also includes {overall.unassigned_department} ticket(s) without a department; these are not in the department rows.</small>}
                </section>

                <section ref={techniciansRef} className="content-card mb-4" style={{ scrollMarginTop: 24 }} aria-labelledby="mgmt-techs">
                    <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
                        <div>
                            <h5 id="mgmt-techs" className="fw-bold mb-1">Technician performance</h5>
                            <small className="text-secondary">Current ticket assignment; active staff with zero tickets are included.</small>
                        </div>
                        <button className="btn btn-outline-primary" type="button" disabled={!!exporting}
                            onClick={()=>exportReport('technicians')}>
                            <i className="bi bi-download me-2" />{exporting==='technicians'?'Downloading...':'Download technician report'}
                        </button>
                    </div>
                    <div className="row g-2 mb-3">
                        <div className="col-12 col-md-6">
                            <label className="form-label" htmlFor="mgmt-search">Search technician or department</label>
                            <input className="form-control" id="mgmt-search" value={search} onChange={e=>setSearch(e.target.value)} />
                        </div>
                        <div className="col-12 col-md-6">
                            <label className="form-label" htmlFor="mgmt-sort">Sort by</label>
                            <select className="form-select" id="mgmt-sort" value={sort} onChange={e=>setSort(e.target.value)}>
                                <option value="name">Department and name</option><option value="outstanding">Outstanding (highest first)</option>
                                <option value="resolved">Resolved (highest first)</option><option value="flagged">Flagged (highest first)</option>
                            </select>
                        </div>
                    </div>
                    <small className="d-block text-secondary mb-2">{shownTechnicians.length} of {data.technicians.length} staff shown. CSV includes all staff under the applied department and date filter.</small>
                    <div className="table-responsive">
                        <table className="table align-middle">
                            <thead><tr>
                                {['Technician','Current department','Total','Outstanding','Resolved','Flagged','Resolution rate','Avg. resolution'].map(label=><th scope="col" key={label}>{label}</th>)}
                            </tr></thead>
                            <tbody>
                                {shownTechnicians.map(t=><tr key={t.user_id}>
                                    <td className="fw-semibold">{t.technician_name}
                                        {!t.active_it && <div><span className="badge text-bg-warning">Not active IT</span></div>}</td>
                                    <td>{t.department_name || 'No department'}</td><td>{t.metrics.total}</td>
                                    <td>{t.metrics.outstanding}</td><td>{t.metrics.resolved}</td><td>{t.metrics.flagged}</td>
                                    <td>{pct(t.metrics.resolution_rate)}</td><td>{time(t.metrics.average_resolution_hours)}</td>
                                </tr>)}
                                {!shownTechnicians.length && <tr><td colSpan={8} className="text-secondary text-center py-3">No matching technicians.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                    <small className="text-secondary">Staff with assigned tickets who are no longer active IT are shown for reconciliation. These figures are workload indicators, not historical productivity scores.</small>
                </section>

                <section ref={slaRef} className="mb-4" style={{ scrollMarginTop: 24 }} aria-labelledby="mgmt-sla">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <div><h5 id="mgmt-sla" className="fw-bold mb-1">SLA and resolution durations</h5>
                        <small className="text-secondary">Elapsed calendar hours, from original submission.</small></div>
                        <button className="btn btn-outline-primary" type="button" disabled={!!exporting}
                            onClick={()=>exportReport('sla')}>
                            <i className="bi bi-download me-2" />{exporting==='sla'?'Downloading...':'Download SLA report'}
                        </button>
                    </div>
                    <div className="row g-3">
                        <div className="col-12 col-lg-6">
                            <div className="content-card h-100">
                                <h5 className="fw-bold">Outstanding ticket ageing</h5>
                                <p className="text-secondary small mb-3">{overall.outstanding} outstanding tickets</p>
                                <AgingBars metrics={overall}/>
                            </div>
                        </div>
                        <div className="col-12 col-lg-6">
                            <div className="content-card h-100">
                                <h5 className="fw-bold">Completed resolution durations</h5>
                                <p className="text-secondary small mb-3">{overall.resolved_with_time} resolved tickets with recorded resolution times</p>
                                <AgingBars metrics={overall} resolved/>
                            </div>
                        </div>
                    </div>
                    <div className="content-card mt-3">
                        <h5 className="fw-bold mb-3">Ageing by department</h5>
                        <div className="table-responsive">
                            <table className="table align-middle">
                                <thead><tr>{['Department','0–4h','>4–24h','>24h–7d','>7d','Pending escalations','Flagged'].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
                                <tbody>{data.departments.map(d=><tr key={d.department_id}>
                                    <td>{d.department_name}</td><td>{d.metrics.age_short}</td><td>{d.metrics.age_medium}</td>
                                    <td>{d.metrics.age_long}</td><td>{d.metrics.age_overdue}</td><td>{d.metrics.escalated}</td><td>{d.metrics.flagged}</td>
                                </tr>)}</tbody>
                            </table>
                        </div>
                        <small className="text-secondary">Flagged = outstanding and over 7 days old or awaiting an escalation review. A ticket meeting both conditions is counted once.</small>
                    </div>
                    <div className="alert alert-info mt-3 mb-0">These are operational duration bands, not contractual SLA compliance scores. Priority-specific deadlines and business-hour calendars have not been defined.</div>
                </section>
            </>}
        </div>
    </>;
}
