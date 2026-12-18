'use client';

import { useEffect, useState } from 'react'
import api from '../api/api'

export default function HelpCentre() {

    const [search, setSearch] = useState('')
    const [results, setResults] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    useEffect(() => {

        const controller = new AbortController()

        const timer = setTimeout(async () => {

            setLoading(true)
            setError('')

            try {

                const response = await api.get(
                    '/help-centre',
                    {
                        params: { search },
                        signal: controller.signal
                    }
                )

                setResults(response.data.data)

            } catch (error) {

                if (!controller.signal.aborted) {
                    setError('Unable to search the Help Centre.')
                }

            } finally {

                if (!controller.signal.aborted) {
                    setLoading(false)
                }

            }

        }, 300)

        return () => {
            clearTimeout(timer)
            controller.abort()
        }

    }, [search])

    return (
        <>

            <h2>Help Centre</h2>

            <p className="text-secondary">
                Find the correct IT department for your issue.
            </p>

            <div className="content-card mb-4">

                <label className="form-label">
                    What do you need help with?
                </label>

                <div className="input-group">

                    <span className="input-group-text">

                        <i className="bi bi-search"></i>

                    </span>

                    <input
                        className="form-control"
                        placeholder="Search printer, laptop, software, Wi-Fi..."
                        value={search}
                        onChange={event =>
                            setSearch(event.target.value)
                        }
                    />

                </div>

            </div>

            {error && (
                <div className="alert alert-danger">{error}</div>
            )}

            {loading ? (

                <p>Searching...</p>

            ) : (

                <>

                    <p className="text-secondary">
                        {results.length} matching categories
                    </p>

                    <div className="row g-3">

                        {results.map(item => (

                            <div
                                className="col-md-6 col-xl-4"
                                key={item.category_id}
                            >

                                <div className="content-card h-100">

                                    <i className="bi bi-life-preserver text-primary fs-3"></i>

                                    <h5 className="mt-3">
                                        {item.category_name}
                                    </h5>

                                    <p className="text-secondary">
                                        {item.description}
                                    </p>

                                    <hr />

                                    <small>Recommended department</small>

                                    <div className="fw-semibold text-primary">

                                        {item.department_name}

                                    </div>

                                </div>

                            </div>

                        ))}

                    </div>

                    {results.length === 0 && (
                        <p>No matching support categories found.</p>
                    )}

                </>

            )}

        </>
    )
}
