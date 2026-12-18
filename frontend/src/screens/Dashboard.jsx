'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import api from '../api/api';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {

    const { user } = useAuth()
    const activeRole = user?.active_role || user?.role_name;

const isRequester = activeRole === 'Requester';

const showInternal = [
    'Service Administrator',
    'IT Personnel'
].includes(activeRole);

    const [tickets, setTickets] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    useEffect(() => {

        api.get('/tickets')

            .then(response => {
                setTickets(response.data.data)
            })

            .catch(error => {
                setError(
                    error.response?.data?.message ||
                    'Unable to load dashboard.'
                )
            })

            .finally(() => {
                setLoading(false)
            })

    }, [])

    const resolved = tickets.filter(ticket =>
        ['Resolved', 'Closed'].includes(ticket.status)
    ).length

    const outstanding = tickets.filter(ticket =>
        !['Resolved', 'Closed', 'Cancelled']
            .includes(ticket.status)
    ).length

    const flagged = tickets.filter(ticket =>
        ticket.requires_escalation
    ).length

    const statistics = [
        {
            label: 'Total tickets',
            value: tickets.length,
            icon: 'bi-ticket-perforated',
            color: 'primary'
        },
        {
            label: 'Outstanding',
            value: outstanding,
            icon: 'bi-clock',
            color: 'warning'
        },
        {
            label: 'Resolved',
            value: resolved,
            icon: 'bi-check-circle',
            color: 'success'
        },
        {
            label: 'Flagged',
            value: flagged,
            icon: 'bi-flag',
            color: 'danger'
        }
    ]

    if (loading) {
        return <p>Loading dashboard...</p>
    }

    if (error) {
        return <div className="alert alert-danger">{error}</div>
    }

    return (
        <>

            <div className="page-heading">

                <div>

                    <div className="eyebrow">
                        SERVICE DESK OVERVIEW
                    </div>

                    <h2>Welcome back, {user.first_name}</h2>

                    <p className="text-secondary">
                        Monitor IT support requests and resolutions.
                    </p>

                </div>

                {[
                    'Requester',
                    'Service Administrator'
                ].includes(activeRole) && (

                    <Link
                        href="/tickets/new"
                        className="btn btn-primary"
                    >

                        <i className="bi bi-plus-lg me-2"></i>

                        New ticket

                    </Link>

                )}

            </div>

            <div className="row g-3 mb-4">

                {statistics
    .filter(stat => !isRequester || stat.label !== 'Flagged')
    .map(stat => (

                    <div
                        className="col-12 col-sm-6 col-xl-3"
                        key={stat.label}
                    >

                        <div className="stat-card">

                            <div className="d-flex justify-content-between">

                                <span className="text-secondary">
                                    {stat.label}
                                </span>

                                <i className={
                                    `bi ${stat.icon} text-${stat.color}`
                                }></i>

                            </div>

                            <h2>{stat.value}</h2>

                        </div>

                    </div>

                ))}

            </div>

            <div className="content-card">

                <div className="d-flex justify-content-between mb-3">

                    <h5>Recent tickets</h5>

                    <Link href="/tickets">
                        View all tickets
                    </Link>

                </div>

                <div className="table-responsive">

                    <table className="table align-middle">

                        <thead>

                            <tr>
                                <th>Reference</th>
                                <th>Subject</th>
                                {showInternal && (
    <th>Department</th>
)}
                                <th>Status</th>
                            </tr>

                        </thead>

                        <tbody>

                            {tickets.slice(0, 5).map(ticket => (

                                <tr key={ticket.ticket_id}>

                                    <td>{ticket.reference_number}</td>

                                    <td>{ticket.title}</td>

                                    {showInternal && (
    <td>
        {ticket.department_name || 'Unassigned'}
    </td>
)}

                                    <td>

                                        <span className="status-pill">
                                            {ticket.status}
                                        </span>

                                    </td>

                                </tr>

                            ))}

                            {tickets.length === 0 && (

                                <tr>

                                    <td colSpan="4"
                                        className="text-center text-secondary">

                                        No tickets available.

                                    </td>

                                </tr>

                            )}

                        </tbody>

                    </table>

                </div>

            </div>

        </>
    )
}
