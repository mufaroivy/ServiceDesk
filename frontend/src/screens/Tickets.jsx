'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';

const STATUSES = [
    'New',
    'Assigned',
    'In Progress',
    'Pending',
    'Resolved',
    'Closed',
    'Reopened',
    'Cancelled'
];

export default function Tickets() {

    const { user } = useAuth();

    const role = user?.active_role || user?.role_name;

    const isRequester = role === 'Requester';

    const isServiceAdmin =
        role === 'Service Administrator';

    const isTechnician = role === 'IT Personnel';

    const showInternal =
        isServiceAdmin || isTechnician;

    const canViewTickets =
        isRequester || showInternal;

    const [tickets, setTickets] = useState([]);
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('');
    const [priority, setPriority] = useState('');
    const [department, setDepartment] = useState('');

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [selectedTicket, setSelectedTicket] =
        useState(null);

    useEffect(() => {

        if (!canViewTickets) return;

        const controller = new AbortController();

        setLoading(true);
        setSelectedTicket(null);
        setError('');

        api.get('/tickets', {
            signal: controller.signal
        })

            .then(response => {
                setTickets(response.data.data || []);
            })

            .catch(error => {

                if (controller.signal.aborted) return;

                setError(
                    error.response?.data?.message ||
                    'Unable to load tickets.'
                );

            })

            .finally(() => {

                if (!controller.signal.aborted) {
                    setLoading(false);
                }

            });

        return () => controller.abort();

    }, [role, canViewTickets]);

    const departments = [
        ...new Set(
            tickets
                .map(ticket => ticket.department_name)
                .filter(Boolean)
        )
    ].sort();

    const filteredTickets = tickets.filter(ticket => {

        const text = [
            ticket.reference_number,
            ticket.title,
            ticket.category_name,
            showInternal
                ? ticket.department_name || ''
                : ''
        ].join(' ').toLowerCase();

        return (

            text.includes(search.toLowerCase()) &&

            (!status || ticket.status === status) &&

            (
                !showInternal ||
                !priority ||
                (priority === 'Unclassified'
                    ? !ticket.priority
                    : ticket.priority === priority)
            ) &&

            (
                !showInternal ||
                !department ||
                ticket.department_name === department
            )

        );

    });

    function resetFilters() {

        setSearch('');
        setStatus('');
        setPriority('');
        setDepartment('');

    }

    function statusClass(value) {

        switch (value) {

            case 'New':
                return 'bg-primary-subtle text-primary';

            case 'Assigned':
            case 'In Progress':
                return 'bg-info-subtle text-info-emphasis';

            case 'Pending':
            case 'Reopened':
                return 'bg-warning-subtle text-warning-emphasis';

            case 'Resolved':
            case 'Closed':
                return 'bg-success-subtle text-success';

            case 'Cancelled':
                return 'bg-secondary-subtle text-secondary';

            default:
                return 'bg-light text-dark';

        }
    }

    if (!canViewTickets) {

        return (

            <div className="content-card">

                <h2>Ticket reporting</h2>

                <p className="text-secondary mb-0">
                    Individual ticket details are restricted
                    to requesters, Service Administrators
                    and assigned IT Personnel.
                </p>

            </div>

        );

    }

    return (

        <>

            <div className="mb-4">

                <h2 className="fw-bold">

                    {isServiceAdmin
                        ? 'Service Desk Tickets'
                        : isTechnician
                            ? 'My Assignments'
                            : 'My Tickets'}

                </h2>

                <p className="text-secondary">

                    {isServiceAdmin
                        ? 'Review and manage IT support tickets.'
                        : isTechnician
                            ? 'View tickets assigned to you.'
                            : 'Track the progress of your IT support requests.'}

                </p>

            </div>

            {isServiceAdmin && (

                <div className="row g-3 mb-4">

                    <div className="col-md-6">

                        <div className="stat-card">

                            <div className="text-secondary">
                                Awaiting review
                            </div>

                            <h2 className="text-primary">

                                {tickets.filter(ticket =>
                                    ticket.status === 'New'
                                ).length}

                            </h2>

                            <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                onClick={() => {

                                    resetFilters();
                                    setStatus('New');

                                }}
                            >
                                View new tickets
                            </button>

                        </div>

                    </div>

                    <div className="col-md-6">

                        <div className="stat-card">

                            <div className="text-secondary">
                                Total tickets
                            </div>

                            <h2>{tickets.length}</h2>

                            <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary"
                                onClick={resetFilters}
                            >
                                View all tickets
                            </button>

                        </div>

                    </div>

                </div>

            )}

            {error && (

                <div className="alert alert-danger">
                    {error}
                </div>

            )}

            <div className="content-card">

                <div className="row g-3 mb-4">

                    <div className="col-md-8">

                        <label className="form-label">
                            Search
                        </label>

                        <input
                            className="form-control"
                            placeholder="Search by reference, subject or category"
                            value={search}
                            onChange={event =>
                                setSearch(event.target.value)
                            }
                        />

                    </div>

                    <div className="col-md-4">

                        <label className="form-label">
                            Status
                        </label>

                        <select
                            className="form-select"
                            value={status}
                            onChange={event =>
                                setStatus(event.target.value)
                            }
                        >

                            <option value="">
                                All statuses
                            </option>

                            {STATUSES.map(item => (

                                <option key={item}>
                                    {item}
                                </option>

                            ))}

                        </select>

                    </div>

                    {showInternal && (

                        <>

                            <div className="col-md-6">

                                <label className="form-label">
                                    Priority
                                </label>

                                <select
                                    className="form-select"
                                    value={priority}
                                    onChange={event =>
                                        setPriority(event.target.value)
                                    }
                                >

                                    <option value="">
                                        All priorities
                                    </option>

                                    {[
                                        'Unclassified',
                                        'Low',
                                        'Medium',
                                        'High',
                                        'Critical'
                                    ].map(item => (

                                        <option key={item}>
                                            {item}
                                        </option>

                                    ))}

                                </select>

                            </div>

                            <div className="col-md-6">

                                <label className="form-label">
                                    Department
                                </label>

                                <select
                                    className="form-select"
                                    value={department}
                                    onChange={event =>
                                        setDepartment(event.target.value)
                                    }
                                >

                                    <option value="">
                                        All departments
                                    </option>

                                    {departments.map(item => (

                                        <option key={item}>
                                            {item}
                                        </option>

                                    ))}

                                </select>

                            </div>

                        </>

                    )}

                    <div className="col-12">

                        <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm"
                            onClick={resetFilters}
                        >

                            <i className="bi bi-arrow-counterclockwise me-1"></i>

                            Reset filters

                        </button>

                    </div>

                </div>

                <p className="text-secondary small">

                    {filteredTickets.length} matching tickets

                </p>

                {loading ? (

                    <div className="text-center py-5">

                        <div className="spinner-border text-primary">
                        </div>

                        <p className="mt-3">Loading tickets...</p>

                    </div>

                ) : (

                    <div className="table-responsive">

                        <table className="table table-hover align-middle">

                            <thead className="table-light">

                                <tr>

                                    <th>Reference</th>
                                    <th>Subject</th>
                                    <th>Category</th>

                                    {showInternal && (

                                        <>
                                            <th>Type</th>
                                            <th>Priority</th>
                                            <th>Department</th>
                                            <th>Technician</th>
                                        </>

                                    )}

                                    <th>Status</th>
                                    <th>Action</th>

                                </tr>

                            </thead>

                            <tbody>

                                {filteredTickets.map(ticket => (

                                    <tr key={ticket.ticket_id}>

                                        <td className="fw-semibold text-primary">
                                            {ticket.reference_number}
                                        </td>

                                        <td>{ticket.title}</td>

                                        <td>{ticket.category_name}</td>

                                        {showInternal && (

                                            <>

                                                <td>
                                                    {ticket.ticket_type ||
                                                        'Unclassified'}
                                                </td>

                                                <td>
                                                    {ticket.priority ||
                                                        'Not set'}
                                                </td>

                                                <td>
                                                    {ticket.department_name ||
                                                        'Unassigned'}
                                                </td>

                                                <td>
                                                    {ticket.technician_name ||
                                                        'Unassigned'}
                                                </td>

                                            </>

                                        )}

                                        <td>

                                            <span className={
                                                `badge ${statusClass(ticket.status)}`
                                            }>
                                                {ticket.status}
                                            </span>

                                        </td>

                                        <td>

                                            <button
                                                type="button"
                                                className="btn btn-sm btn-outline-primary"
                                                onClick={() =>
                                                    setSelectedTicket(ticket)
                                                }
                                            >
                                                View details
                                            </button>

                                        </td>

                                    </tr>

                                ))}

                                {filteredTickets.length === 0 && (

                                    <tr>

                                        <td
                                            colSpan={showInternal ? 9 : 5}
                                            className="text-center
                                                text-secondary py-5"
                                        >

                                            No matching tickets found.

                                        </td>

                                    </tr>

                                )}

                            </tbody>

                        </table>

                    </div>

                )}

            </div>

            {selectedTicket && (

                <div className="content-card mt-4">

                    <div className="d-flex justify-content-between
                        align-items-center mb-4">

                        <h5 className="text-primary fw-bold mb-0">

                            {selectedTicket.reference_number}

                        </h5>

                        <button
                            type="button"
                            className="btn-close"
                            aria-label="Close ticket details"
                            onClick={() => setSelectedTicket(null)}
                        />

                    </div>

                    <h4>{selectedTicket.title}</h4>

                    <div className="row g-3 my-3">

                        <div className="col-md-6">

                            <small className="text-secondary">
                                Category
                            </small>

                            <div>{selectedTicket.category_name}</div>

                        </div>

                        <div className="col-md-6">

                            <small className="text-secondary">
                                Status
                            </small>

                            <div>{selectedTicket.status}</div>

                        </div>

                        <div className="col-12">

                            <small className="text-secondary">
                                Submitted
                            </small>

                            <div>

                                {new Date(
                                    selectedTicket.created_at
                                ).toLocaleString('en-GB', {
                                    timeZone: 'Africa/Harare'
                                })}

                            </div>

                        </div>

                        {showInternal && (

                            <>

                                <div className="col-md-6">

                                    <small className="text-secondary">
                                        Ticket type
                                    </small>

                                    <div>
                                        {selectedTicket.ticket_type ||
                                            'Unclassified'}
                                    </div>

                                </div>

                                <div className="col-md-6">

                                    <small className="text-secondary">
                                        Priority
                                    </small>

                                    <div>
                                        {selectedTicket.priority ||
                                            'Not set'}
                                    </div>

                                </div>

                                <div className="col-md-6">

                                    <small className="text-secondary">
                                        Department
                                    </small>

                                    <div>
                                        {selectedTicket.department_name ||
                                            'Unassigned'}
                                    </div>

                                </div>

                                <div className="col-md-6">

                                    <small className="text-secondary">
                                        Technician
                                    </small>

                                    <div>
                                        {selectedTicket.technician_name ||
                                            'Unassigned'}
                                    </div>

                                </div>

                            </>

                        )}

                    </div>

                    <h6 className="fw-semibold">
                        Description
                    </h6>

                    <div
                        className="bg-light rounded p-3"
                        style={{
                            whiteSpace: 'pre-wrap',
                            overflowWrap: 'anywhere'
                        }}
                    >

                        {selectedTicket.description}

                    </div>

                </div>

            )}

        </>

    );
}