import { useEffect, useState } from 'react'
import api from '../api/api'

export default function Tickets() {

    const [tickets, setTickets] = useState([])
    const [search, setSearch] = useState('')
    const [status, setStatus] = useState('')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    useEffect(() => {

        api.get('/tickets')

            .then(response =>
                setTickets(response.data.data)
            )

            .catch(error =>
                setError(
                    error.response?.data?.message ||
                    'Unable to load tickets.'
                )
            )

            .finally(() =>
                setLoading(false)
            )

    }, [])

    const filteredTickets = tickets.filter(ticket => {

        const text = [
            ticket.reference_number,
            ticket.title,
            ticket.department_name || ''
        ].join(' ').toLowerCase()

        return text.includes(search.toLowerCase()) &&
            (!status || ticket.status === status)
    })

    return (
        <>

            <h2>Tickets</h2>

            <p className="text-secondary">
                View and track your accessible IT requests.
            </p>

            {error && (
                <div className="alert alert-danger">{error}</div>
            )}

            <div className="content-card">

                <div className="row g-3 mb-4">

                    <div className="col-md-8">

                        <input
                            className="form-control"
                            placeholder="Search by reference, subject or department"
                            value={search}
                            onChange={event =>
                                setSearch(event.target.value)
                            }
                        />

                    </div>

                    <div className="col-md-4">

                        <select
                            className="form-select"
                            value={status}
                            onChange={event =>
                                setStatus(event.target.value)
                            }
                        >

                            <option value="">All statuses</option>

                            {[
                                'New',
                                'Assigned',
                                'In Progress',
                                'Pending',
                                'Resolved',
                                'Closed',
                                'Reopened',
                                'Cancelled'
                            ].map(item => (

                                <option key={item}>{item}</option>

                            ))}

                        </select>

                    </div>

                </div>

                {loading ? (

                    <p>Loading tickets...</p>

                ) : (

                    <div className="table-responsive">

                        <table className="table align-middle">

                            <thead>

                                <tr>
                                    <th>Reference</th>
                                    <th>Subject</th>
                                    <th>Department</th>
                                    <th>Priority</th>
                                    <th>Status</th>
                                    <th>Duration</th>
                                </tr>

                            </thead>

                            <tbody>

                                {filteredTickets.map(ticket => (

                                    <tr key={ticket.ticket_id}>

                                        <td className="fw-semibold">
                                            {ticket.reference_number}
                                        </td>

                                        <td>{ticket.title}</td>

                                        <td>
                                            {ticket.department_name ||
                                                'Unassigned'}
                                        </td>

                                        <td>{ticket.priority}</td>

                                        <td>

                                            <span className="status-pill">
                                                {ticket.status}
                                            </span>

                                        </td>

                                        <td>
                                            {ticket.duration_classification ||
                                                'N/A'}
                                        </td>

                                    </tr>

                                ))}

                                {filteredTickets.length === 0 && (

                                    <tr>

                                        <td colSpan="6"
                                            className="text-center text-secondary">

                                            No matching tickets.

                                        </td>

                                    </tr>

                                )}

                            </tbody>

                        </table>

                    </div>

                )}

            </div>

        </>
    )
}
