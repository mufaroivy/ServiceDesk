'use client';

import { useEffect, useState } from 'react';
import api from '../api/api';

export default function TicketAssignment({
    ticket,
    onSaved,
    onReload
}) {

    const [departments, setDepartments] =
        useState([]);

    const [technicians, setTechnicians] =
        useState([]);

    const [suggestedDepartment, setSuggestedDepartment] =
        useState('');

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [conflict, setConflict] = useState(false);
    const [optionsLoaded, setOptionsLoaded] = useState(false);

    const [form, setForm] = useState({
        ticket_type: ticket.ticket_type || '',
        priority: ticket.priority || '',
        department_id: String(
            ticket.department_id || ''
        ),
        assigned_to: String(
            ticket.assigned_to || ''
        ),
        assignment_notes: ''
    });

    const terminalStatuses = [
        'Resolved',
        'Closed',
        'Cancelled'
    ];

    const readOnly = terminalStatuses.includes(
        ticket.status
    );

    useEffect(() => {

        if (readOnly) {
            setLoading(false);
            return;
        }

        const controller = new AbortController();

        api.get(
            `/tickets/${ticket.ticket_id}/assignment-options`,
            {
                signal: controller.signal
            }
        )

            .then(response => {

                const data = response.data.data;

                setDepartments(
                    data.departments || []
                );

                setTechnicians(
                    data.technicians || []
                );

                setSuggestedDepartment(
                    data.suggested_department_name || ''
                );

                setOptionsLoaded(true);

            })

            .catch(err => {

                if (controller.signal.aborted) return;

                setError(
                    err.response?.data?.message ||
                    'Unable to retrieve assignment options.'
                );

            })

            .finally(() => {

                if (!controller.signal.aborted) {
                    setLoading(false);
                }

            });

        return () => controller.abort();

    }, [ticket.ticket_id, readOnly]);

    const eligibleTechnicians = technicians.filter(
        technician =>
            String(technician.department_id) ===
            form.department_id
    );

    const assignmentChanged =
        ticket.status === 'New' ||
        String(ticket.department_id || '') !==
            form.department_id ||
        String(ticket.assigned_to || '') !==
            form.assigned_to;

    function handleChange(event) {

        const { name, value } = event.target;

        setForm(previous => {

            if (name === 'department_id') {

                return {
                    ...previous,
                    department_id: value,
                    assigned_to: '',
                    assignment_notes: ''
                };

            }

            return {
                ...previous,
                [name]: value
            };

        });

    }

    async function handleSubmit(event) {

        event.preventDefault();

        if (saving || conflict || !optionsLoaded) {
            return;
        }

        setError('');
        if (assignmentChanged && form.assignment_notes.trim().length > 0 && form.assignment_notes.trim().length < 5) return;

        if (
            !form.ticket_type ||
            !form.priority ||
            !form.department_id ||
            !form.assigned_to
        ) {
            setError(
                'Please complete all classification and assignment fields.'
            );
            return;
        }

        setSaving(true);

        try {

            const response = await api.patch(
                `/tickets/${ticket.ticket_id}/assign`,
                {
                    ticket_type: form.ticket_type,
                    priority: form.priority,
                    department_id: Number(
                        form.department_id
                    ),
                    assigned_to: Number(
                        form.assigned_to
                    ),
                    assignment_notes:
                        assignmentChanged
                            ? form.assignment_notes.trim()
                            : '',
                    assignment_version:
                        ticket.assignment_version
                }
            );

            onSaved(
                response.data.message ||
                'Ticket updated successfully.'
            );

        } catch (err) {

            if (err.response?.status === 409) {
                setConflict(true);
            }

            setError(
                err.response?.data?.message ||
                'Unable to assign this ticket.'
            );

        } finally {

            setSaving(false);

        }
    }

    if (readOnly) {

        return (

            <div className="alert alert-secondary mt-4">

                <i className="bi bi-lock me-2"></i>

                This ticket is {ticket.status.toLowerCase()}
                {' '}and cannot currently be reassigned.

            </div>

        );

    }

    return (

        <div className="border-top pt-4 mt-4">

            <h5 className="fw-bold mb-2">

                <i className="bi bi-person-gear me-2"></i>

                Classification and assignment

            </h5>

            <p className="text-secondary mb-4">

                Determine the ticket type, priority,
                responsible department and assigned technician.

            </p>

            {error && (

                <div className="alert alert-danger" role="alert">

                    {error}

                    {conflict && (

                        <div className="mt-3">

                            <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={onReload}
                            >
                                Refresh ticket list
                            </button>

                        </div>

                    )}

                </div>

            )}

            {suggestedDepartment && (

                <div className="alert alert-info">

                    <strong>

                        <i className="bi bi-lightbulb me-2"></i>

                        Suggested department:

                    </strong>

                    {' '}{suggestedDepartment}

                    <div className="small mt-1">

                        Based on the submitted category.
                        You may select a different department.

                    </div>

                </div>

            )}

            {loading ? (

                <div className="text-center py-4">

                    <div className="spinner-border text-primary">
                    </div>

                    <p className="mt-2 text-secondary">
                        Loading assignment options...
                    </p>

                </div>

            ) : (

                <form onSubmit={handleSubmit}>

                    <fieldset disabled={
                        saving ||
                        conflict ||
                        !optionsLoaded
                    }>

                        <div className="row g-3">

                            <div className="col-md-6">

                                <label
                                    htmlFor="assignment-type"
                                    className="form-label fw-semibold"
                                >
                                    Ticket type
                                </label>

                                <select
                                    id="assignment-type"
                                    name="ticket_type"
                                    className="form-select"
                                    value={form.ticket_type}
                                    onChange={handleChange}
                                    required
                                >

                                    <option value="">
                                        Select ticket type
                                    </option>

                                    <option value="Incident">
                                        Incident
                                    </option>

                                    <option value="Service Request">
                                        Service Request
                                    </option>

                                </select>

                                <small className="text-secondary">

                                    Incident: something has stopped
                                    working. Service Request: a
                                    request for a service or access.

                                </small>

                            </div>

                            <div className="col-md-6">

                                <label
                                    htmlFor="assignment-priority"
                                    className="form-label fw-semibold"
                                >
                                    Priority
                                </label>

                                <select
                                    id="assignment-priority"
                                    name="priority"
                                    className="form-select"
                                    value={form.priority}
                                    onChange={handleChange}
                                    required
                                >

                                    <option value="">
                                        Select priority
                                    </option>

                                    {[
                                        'Low',
                                        'Medium',
                                        'High',
                                        'Critical'
                                    ].map(priority => (

                                        <option
                                            key={priority}
                                            value={priority}
                                        >
                                            {priority}
                                        </option>

                                    ))}

                                </select>

                            </div>

                            <div className="col-12">

                                <label
                                    htmlFor="assignment-department"
                                    className="form-label fw-semibold"
                                >
                                    Responsible department
                                </label>

                                <select
                                    id="assignment-department"
                                    name="department_id"
                                    className="form-select"
                                    value={form.department_id}
                                    onChange={handleChange}
                                    required
                                >

                                    <option value="">
                                        Select an IT department
                                    </option>

                                    {departments.map(department => (

                                        <option
                                            key={department.department_id}
                                            value={department.department_id}
                                        >
                                            {department.department_name}
                                        </option>

                                    ))}

                                </select>

                            </div>

                            <div className="col-12">

                                <label
                                    htmlFor="assignment-technician"
                                    className="form-label fw-semibold"
                                >
                                    Assign to
                                </label>

                                <select
                                    id="assignment-technician"
                                    name="assigned_to"
                                    className="form-select"
                                    value={form.assigned_to}
                                    onChange={handleChange}
                                    disabled={!form.department_id}
                                    required
                                >

                                    <option value="">

                                        {form.department_id
                                            ? 'Select an IT employee'
                                            : 'Select a department first'}

                                    </option>

                                    {eligibleTechnicians.map(technician => (

                                        <option
                                            key={technician.user_id}
                                            value={technician.user_id}
                                        >
                                            {technician.first_name}
                                            {' '}
                                            {technician.last_name}
                                            {' — '}
                                            {technician.employee_number}
                                        </option>

                                    ))}

                                </select>

                                {form.department_id && (

                                    <small className="text-secondary">

                                        {eligibleTechnicians.length}
                                        {' '}eligible IT employees

                                    </small>

                                )}

                                {form.department_id &&
                                    eligibleTechnicians.length === 0 && (

                                        <div className="alert alert-warning mt-2">

                                            No active IT Personnel
                                            are allocated to this department.
                                            Use User Management
                                            to allocate an employee.

                                        </div>

                                )}

                            </div>

                            {assignmentChanged && (

                                <div className="col-12">

                                    <label
                                        htmlFor="assignment-notes"
                                        className="form-label fw-semibold"
                                    >
                                        Internal assignment notes
                                        {' '}
                                        <span className="text-secondary fw-normal">
                                            (optional)
                                        </span>
                                    </label>

                                    <textarea
                                        id="assignment-notes"
                                        name="assignment_notes"
                                        className="form-control"
                                        rows={4}
                                        maxLength={2000}
                                        value={form.assignment_notes}
                                        onChange={handleChange}
                                        placeholder="Provide instructions to the assigned IT employee..."
                                    />

                                    <small className="text-secondary">

                                        These notes are not visible
                                        to the requester.

                                    </small>

                                </div>

                            )}

                            <div className="col-12 mt-4">

                                <button
                                    type="submit"
                                    className="btn btn-primary"
                                    disabled={
                                        saving ||
                                        conflict || (assignmentChanged && form.assignment_notes.trim().length > 0 && form.assignment_notes.trim().length < 5) ||
                                        !form.ticket_type ||
                                        !form.priority ||
                                        !form.department_id ||
                                        !form.assigned_to ||
                                        !eligibleTechnicians.some(
                                            technician =>
                                                String(technician.user_id) ===
                                                form.assigned_to
                                        )
                                    }
                                >

                                    <i className="bi bi-check-circle me-2"></i>

                                    {saving
                                        ? 'Saving...'
                                        : assignmentChanged
                                            ? ticket.assigned_to
                                                ? 'Reassign ticket'
                                                : 'Classify and assign ticket'
                                            : 'Update classification'}

                                </button>

                            </div>

                        </div>

                    </fieldset>

                </form>

            )}

        </div>

    );
}