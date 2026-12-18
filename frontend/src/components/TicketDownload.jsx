'use client';

import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { downloadCsv } from '../api/downloadCsv';

export default function TicketDownload() {
    const { user } = useAuth();

    const [downloading, setDownloading] = useState(false);
    const [success, setSuccess] = useState('');
    const [error, setError] = useState('');

    const role = user?.active_role || user?.role_name;

    const permittedRoles = [
        'Service Administrator',
        'IT Personnel',
        'IT Department Manager',
        'Head of IT'
    ];

    async function handleDownload() {
        setDownloading(true);
        setSuccess('');
        setError('');

        try {
            const date = new Date()
                .toISOString()
                .slice(0, 10);

            let filename;

            if (role === 'IT Personnel') {
                filename = `my-assigned-tickets-${date}.csv`;

            } else if (role === 'Service Administrator') {
                filename = `all-service-desk-tickets-${date}.csv`;

            } else {
                filename = `department-performance-${date}.csv`;
            }

            await downloadCsv(
                '/ticket-exports',
                filename
            );

            setSuccess('Report exported successfully.');

        } catch (err) {
            setError(err.message);

        } finally {
            setDownloading(false);
        }
    }

    if (!permittedRoles.includes(role)) {
        return null;
    }

    const label =
        role === 'IT Personnel'
            ? 'Download my assigned tickets'
            : role === 'Service Administrator'
                ? 'Download all tickets'
                : 'Download department performance';

    return (
        <div className="mb-3">

            <div className="d-flex justify-content-end">
                <button
                    type="button"
                    className="btn btn-outline-primary"
                    onClick={handleDownload}
                    disabled={downloading}
                >
                    <i className="bi bi-download me-2"></i>

                    {downloading ? 'Downloading...' : label}
                </button>
            </div>

            {success && (
                <div
                    className="alert alert-success mt-3"
                    role="status"
                >
                    <i className="bi bi-check-circle me-2"></i>
                    {success}
                </div>
            )}

            {error && (
                <div
                    className="alert alert-danger mt-3"
                    role="alert"
                >
                    {error}
                </div>
            )}

        </div>
    );
}