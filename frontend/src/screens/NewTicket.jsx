'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '../api/api';

const EMPTY_FORM = {
    category_id: '',
    title: '',
    description: ''
};

export default function NewTicket() {

    const [categories, setCategories] = useState([]);
    const [form, setForm] = useState(EMPTY_FORM);

    const [loadingCategories, setLoadingCategories] =
        useState(true);

    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [submittedTicket, setSubmittedTicket] =
        useState(null);

    useEffect(() => {

        const controller = new AbortController();

        api.get('/tickets/categories', {
            signal: controller.signal
        })
            .then(response => {
                setCategories(response.data.data || []);
            })
            .catch(error => {

                if (controller.signal.aborted) return;

                setError(
                    error.response?.data?.message ||
                    'Unable to retrieve ticket categories.'
                );

            })
            .finally(() => {

                if (!controller.signal.aborted) {
                    setLoadingCategories(false);
                }

            });

        return () => controller.abort();

    }, []);

    function handleChange(event) {

        const { name, value } = event.target;

        setForm(previous => ({
            ...previous,
            [name]: value
        }));

    }

    async function handleSubmit(event) {

        event.preventDefault();

        if (submitting || submittedTicket) return;

        setError('');

        if (
            !form.category_id ||
            !form.title.trim() ||
            !form.description.trim()
        ) {
            setError(
                'Please complete all required fields.'
            );
            return;
        }

        setSubmitting(true);

        try {

            const response = await api.post('/tickets', {
                category_id: Number(form.category_id),
                title: form.title.trim(),
                description: form.description.trim()
            });

            setSubmittedTicket(response.data.data);

        } catch (error) {

            setError(
                error.response?.data?.message ||
                'Unable to submit your ticket.'
            );

        } finally {

            setSubmitting(false);

        }
    }

    function submitAnotherTicket() {

        setForm({ ...EMPTY_FORM });
        setSubmittedTicket(null);
        setError('');

    }

    if (submittedTicket) {

        return (

            <div className="content-card text-center p-5">

                <i className="bi bi-check-circle-fill
                    text-success display-3">
                </i>

                <h2 className="fw-bold mt-4">
                    Ticket submitted successfully
                </h2>

                <p className="text-secondary">
                    Your request has been received
                    by the Service Desk.
                </p>

                <div className="bg-light rounded p-4 my-4">

                    <div className="text-secondary mb-2">
                        Your ticket reference
                    </div>

                    <h2 className="text-primary fw-bold">

                        {submittedTicket.reference_number}

                    </h2>

                    <span className="badge bg-primary-subtle
                        text-primary mt-2">

                        {submittedTicket.status}

                    </span>

                </div>

                <p className="text-secondary">
                    Keep this reference number for any
                    follow-up regarding your ticket.
                    You can track its progress from the
                    Tickets page.
                </p>

                <div className="d-flex flex-wrap
                    justify-content-center gap-3 mt-4">

                    <Link
                        href="/tickets"
                        className="btn btn-primary"
                    >
                        View my tickets
                    </Link>

                    <button
                        type="button"
                        className="btn btn-outline-primary"
                        onClick={submitAnotherTicket}
                    >
                        Submit another ticket
                    </button>

                </div>

            </div>

        );

    }

    return (

        <>

            <div className="page-heading mb-4">

                <div>

                    <h2 className="fw-bold">
                        Submit a ticket
                    </h2>

                    <p className="text-secondary">
                        Tell us what you need help with.
                        The Service Desk will review your request.
                    </p>

                </div>

            </div>

            <div className="content-card ticket-form">

                {error && (

                    <div
                        className="alert alert-danger"
                        role="alert"
                    >
                        {error}
                    </div>

                )}

                <div className="alert alert-info mb-4">

                    <div className="fw-semibold mb-2">

                        <i className="bi bi-info-circle me-2"></i>

                        Before submitting

                    </div>

                    Describe what you tried, what happened,
                    and whether other employees are also affected.
                    Include any relevant error messages.

                    Do not include passwords, PINs
                    or other confidential credentials.

                </div>

                <form onSubmit={handleSubmit}>

                    <fieldset disabled={
                        submitting || loadingCategories
                    }>

                        <div className="row g-4">

                            <div className="col-12">

                                <label
                                    htmlFor="category_id"
                                    className="form-label fw-semibold"
                                >
                                    Category
                                </label>

                                <select
                                    id="category_id"
                                    name="category_id"
                                    className="form-select"
                                    value={form.category_id}
                                    onChange={handleChange}
                                    required
                                >

                                    <option value="">

                                        {loadingCategories
                                            ? 'Loading categories...'
                                            : 'Select a category'}

                                    </option>

                                    {categories.map(category => (

                                        <option
                                            key={category.category_id}
                                            value={category.category_id}
                                        >
                                            {category.category_name}
                                        </option>

                                    ))}

                                </select>

                                <small className="text-secondary">

                                    Select Other if none of the
                                    categories match your issue.

                                </small>

                            </div>

                            <div className="col-12">

                                <label
                                    htmlFor="title"
                                    className="form-label fw-semibold"
                                >
                                    Subject
                                </label>

                                <input
                                    id="title"
                                    name="title"
                                    className="form-control"
                                    value={form.title}
                                    onChange={handleChange}
                                    maxLength={200}
                                    placeholder="Briefly describe your issue"
                                    required
                                />

                            </div>

                            <div className="col-12">

                                <label
                                    htmlFor="description"
                                    className="form-label fw-semibold"
                                >
                                    Description
                                </label>

                                <textarea
                                    id="description"
                                    name="description"
                                    className="form-control"
                                    value={form.description}
                                    onChange={handleChange}
                                    rows={7}
                                    maxLength={10000}
                                    placeholder="What were you trying to do? What happened instead? Who is affected?"
                                    required
                                />

                                <div className="text-end
                                    text-secondary small mt-1">

                                    {form.description.length}/10000

                                </div>

                            </div>

                            <div className="col-12">

                                <div className="d-flex
                                    flex-wrap gap-2">

                                    <button
                                        type="submit"
                                        className="btn btn-primary"
                                        disabled={
                                            submitting ||
                                            loadingCategories
                                        }
                                    >

                                        <i className="bi bi-send me-2"></i>

                                        {submitting
                                            ? 'Submitting...'
                                            : 'Submit ticket'}

                                    </button>

                                    <Link
                                        href="/tickets"
                                        className="btn btn-outline-secondary"
                                    >
                                        Cancel
                                    </Link>

                                </div>

                            </div>

                        </div>

                    </fieldset>

                </form>

            </div>

        </>

    );
}