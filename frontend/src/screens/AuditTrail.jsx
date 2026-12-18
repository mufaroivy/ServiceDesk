'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { downloadCsv } from '../api/downloadCsv';

const emptyFilters = {
    search: '',
    action: '',
    entity: '',
    from: '',
    to: ''
};

export default function AuditTrail() {
    const { user } = useAuth();

    const role = user?.active_role || user?.role_name;

    const allowed = [
        'Super Administrator',
        'Service Administrator'
    ].includes(role);

    const [logs, setLogs] = useState([]);
    const [filters, setFilters] = useState(emptyFilters);
    const [appliedFilters, setAppliedFilters] =
        useState(emptyFilters);

    const [options, setOptions] = useState({
        actions: [],
        entities: []
    });

    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [downloading, setDownloading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [expanded, setExpanded] = useState(null);
    const [refresh, setRefresh] = useState(0);

    useEffect(() => {
        if (!allowed) return;

        const controller = new AbortController();

        async function loadLogs() {
            setLoading(true);
            setError('');
            setExpanded(null);

            try {
                const response = await api.get('/audit-logs', {
                    params: {
                        ...appliedFilters,
                        page
                    },
                    signal: controller.signal
                });

                setLogs(response.data.logs || []);
                setOptions(response.data.filters || {
                    actions: [],
                    entities: []
                });
                setTotal(response.data.total || 0);
                setHasMore(response.data.hasMore);

            } catch (err) {
                if (controller.signal.aborted) return;

                setLogs([]);
                setError(
                    err.response?.data?.message ||
                    'Failed to load audit trail.'
                );
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        loadLogs();

        return () => controller.abort();

    }, [allowed, role, appliedFilters, page, refresh]);

    function updateFilter(event) {
        const { name, value } = event.target;

        setFilters(previous => ({
            ...previous,
            [name]: value
        }));
    }

    function applyFilters(event) {
        event.preventDefault();

        if (
            filters.from &&
            filters.to &&
            filters.from > filters.to
        ) {
            setError('The end date must follow the start date.');
            return;
        }

        setPage(1);
        setSuccess('');
        setAppliedFilters({ ...filters });
    }

    function resetFilters() {
        setFilters({ ...emptyFilters });
        setAppliedFilters({ ...emptyFilters });
        setPage(1);
        setError('');
        setSuccess('');
    }

    async function handleDownload() {
        setDownloading(true);
        setError('');
        setSuccess('');

        try {
            const date = new Date()
                .toISOString()
                .slice(0, 10);

            await downloadCsv(
                '/audit-logs/export',
                `audit-trail-${date}.csv`,
                appliedFilters
            );

            setSuccess('Audit trail exported successfully.');

            // Refresh to show the export audit entry.
            setRefresh(value => value + 1);

        } catch (err) {
            setError(err.message);
        } finally {
            setDownloading(false);
        }
    }

    function formatDate(value) {
        if (!value) return '—';

        return new Date(value).toLocaleString('en-GB', {
            timeZone: 'Africa/Harare'
        });
    }

    function formatLabel(value) {
        return String(value || '—')
            .replace(/_/g, ' ')
            .toLowerCase()
            .replace(/\b\w/g, char => char.toUpperCase());
    }

    if (!allowed) {
        return (
            <div className="alert alert-danger">
                You do not have permission to view the audit trail.
            </div>
        );
    }

    return (
        <div>
            <div className="d-flex flex-wrap
                justify-content-between align-items-center
                gap-3 mb-4">

                <div>
                    <h1 className="h3 fw-bold">Audit Trail</h1>

                    <p className="text-secondary mb-0">
                        Monitor system activity and administrative
                        actions.
                    </p>
                </div>

                <button
                    type="button"
                    className="btn btn-primary"
                    disabled={downloading || loading}
                    onClick={handleDownload}
                >
                    <i className="bi bi-download me-2"></i>

                    {downloading
                        ? 'Downloading...'
                        : 'Download CSV'}
                </button>
            </div>

            {error && (
                <div className="alert alert-danger" role="alert">
                    {error}
                </div>
            )}

            {success && (
                <div className="alert alert-success" role="status">
                    <i className="bi bi-check-circle me-2"></i>
                    {success}
                </div>
            )}

            <div className="card border-0 shadow-sm mb-4">
                <div className="card-body p-4">
                    <form onSubmit={applyFilters}>

                        <div className="row g-3">

                            <div className="col-12">
                                <label className="form-label">
                                    Search activity
                                </label>

                                <input
                                    className="form-control"
                                    name="search"
                                    value={filters.search}
                                    onChange={updateFilter}
                                    placeholder="Name, email, employee number or ticket reference"
                                />
                            </div>

                            <div className="col-md-6">
                                <label className="form-label">
                                    Action
                                </label>

                                <select
                                    className="form-select"
                                    name="action"
                                    value={filters.action}
                                    onChange={updateFilter}
                                >
                                    <option value="">
                                        All actions
                                    </option>

                                    {options.actions.map(action => (
                                        <option
                                            key={action}
                                            value={action}
                                        >
                                            {formatLabel(action)}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="col-md-6">
                                <label className="form-label">
                                    Entity type
                                </label>

                                <select
                                    className="form-select"
                                    name="entity"
                                    value={filters.entity}
                                    onChange={updateFilter}
                                >
                                    <option value="">
                                        All entities
                                    </option>

                                    {options.entities.map(entity => (
                                        <option
                                            key={entity}
                                            value={entity}
                                        >
                                            {formatLabel(entity)}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="col-md-6">
                                <label className="form-label">
                                    From date
                                </label>

                                <input
                                    type="date"
                                    className="form-control"
                                    name="from"
                                    value={filters.from}
                                    onChange={updateFilter}
                                />
                            </div>

                            <div className="col-md-6">
                                <label className="form-label">
                                    To date
                                </label>

                                <input
                                    type="date"
                                    className="form-control"
                                    name="to"
                                    value={filters.to}
                                    onChange={updateFilter}
                                />
                            </div>

                        </div>

                        <div className="d-flex flex-wrap gap-2 mt-4">
                            <button
                                type="submit"
                                className="btn btn-primary"
                            >
                                <i className="bi bi-funnel me-2"></i>
                                Apply filters
                            </button>

                            <button
                                type="button"
                                className="btn btn-outline-secondary"
                                onClick={resetFilters}
                            >
                                Reset filters
                            </button>
                        </div>

                        <small className="text-secondary d-block mt-3">
                            CSV downloads include all records matching
                            the applied filters.
                        </small>

                    </form>
                </div>
            </div>

            <div className="card border-0 shadow-sm">
                <div className="card-body">

                    <div className="d-flex align-items-center
                        justify-content-between mb-3">

                        <h5 className="mb-0">Activity records</h5>

                        <span className="text-secondary">
                            {total} records
                        </span>
                    </div>

                    {loading ? (
                        <div className="text-center py-5">
                            <div className="spinner-border
                                text-primary">
                            </div>

                            <p className="mt-3">
                                Loading audit records...
                            </p>
                        </div>
                    ) : (
                        <div className="table-responsive">

                            <table className="table table-hover
                                align-middle">

                                <thead className="table-light">
                                    <tr>
                                        <th>Date and time</th>
                                        <th>Performed by</th>
                                        <th>Action</th>
                                        <th>Entity</th>
                                        <th>Reference / Target</th>
                                        <th>Details</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {logs.length === 0 && (
                                        <tr>
                                            <td
                                                colSpan="6"
                                                className="text-center
                                                    text-secondary py-5"
                                            >
                                                No matching audit
                                                records found.
                                            </td>
                                        </tr>
                                    )}

                                    {logs.map(log => (
                                        <tr key={log.log_id}>
                                            <td>
                                                {formatDate(
                                                    log.created_at
                                                )}
                                            </td>

                                            <td>
                                                <div className="fw-semibold">
                                                    {log.performed_by}
                                                </div>

                                                <small className="text-secondary d-block">
                                                    {log.actor_employee_number}
                                                </small>

                                                <small className="text-secondary">
                                                    {log.actor_email}
                                                </small>
                                            </td>

                                            <td>
                                                <span className="badge
                                                    bg-primary-subtle
                                                    text-primary">
                                                    {formatLabel(log.action)}
                                                </span>
                                            </td>

                                            <td>
                                                {formatLabel(log.entity_type)}
                                            </td>

                                            <td>
                                                {log.ticket_reference ||
                                                    log.affected_user ||
                                                    log.entity_id ||
                                                    '—'}
                                            </td>

                                            <td>
                                                <button
                                                    type="button"
                                                    className="btn
                                                        btn-sm
                                                        btn-outline-primary"
                                                    onClick={() =>
                                                        setExpanded(
                                                            expanded === log.log_id
                                                                ? null
                                                                : log.log_id
                                                        )
                                                    }
                                                >
                                                    {expanded === log.log_id
                                                        ? 'Hide'
                                                        : 'View'}
                                                </button>

                                                {expanded === log.log_id && (
                                                    <pre
                                                        className="bg-light
                                                            rounded p-2 mt-2
                                                            small"
                                                        style={{
                                                            whiteSpace: 'pre-wrap',
                                                            minWidth: '220px'
                                                        }}
                                                    >
                                                        {JSON.stringify(
                                                            log.details,
                                                            null,
                                                            2
                                                        )}
                                                    </pre>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div className="d-flex
                        justify-content-between
                        align-items-center mt-3">

                        <button
                            className="btn btn-outline-secondary"
                            disabled={page === 1 || loading}
                            onClick={() => setPage(value => value - 1)}
                        >
                            Previous
                        </button>

                        <span>Page {page}</span>

                        <button
                            className="btn btn-outline-secondary"
                            disabled={!hasMore || loading}
                            onClick={() => setPage(value => value + 1)}
                        >
                            Next
                        </button>

                    </div>
                </div>
            </div>
        </div>
    );
}