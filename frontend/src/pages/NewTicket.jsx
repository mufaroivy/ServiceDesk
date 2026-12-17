import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../api/api'

export default function NewTicket() {

    const navigate = useNavigate()

    const [categories, setCategories] = useState([])
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [loading, setLoading] = useState(false)

    const [form, setForm] = useState({
        ticket_type: 'Incident',
        title: '',
        description: '',
        category_id: '',
        priority: 'Medium'
    })

    useEffect(() => {

        api.get('/categories')

            .then(response =>
                setCategories(response.data.data)
            )

            .catch(() =>
                setError('Unable to retrieve ticket categories.')
            )

    }, [])

    const selectedCategory = categories.find(category =>
        String(category.category_id) === form.category_id
    )

    function handleChange(event) {

        setForm(previous => ({
            ...previous,
            [event.target.name]: event.target.value
        }))
    }

    async function handleSubmit(event) {

        event.preventDefault()

        setError('')
        setSuccess('')
        setLoading(true)

        try {

            const response = await api.post('/tickets', {
                ...form,
                category_id: Number(form.category_id)
            })

            setSuccess(
                `Ticket ${response.data.data.reference_number}
                submitted successfully.`
            )

        } catch (error) {

            setError(
                error.response?.data?.message ||
                'Unable to submit ticket.'
            )

        } finally {

            setLoading(false)
        }
    }

    return (
        <>

            <h2>Submit a ticket</h2>

            <p className="text-secondary">
                Report an IT incident or request a service.
            </p>

            <div className="content-card ticket-form">

                {error && (
                    <div className="alert alert-danger">
                        {error}
                    </div>
                )}

                {success ? (

                    <div>

                        <div className="alert alert-success">
                            {success}
                        </div>

                        <button
                            className="btn btn-primary"
                            onClick={() => navigate('/tickets')}
                        >
                            View my tickets
                        </button>

                    </div>

                ) : (

                    <form onSubmit={handleSubmit}>

                        <div className="row g-3">

                            <div className="col-md-6">

                                <label className="form-label">
                                    Ticket type
                                </label>

                                <select
                                    className="form-select"
                                    name="ticket_type"
                                    value={form.ticket_type}
                                    onChange={handleChange}
                                >
                                    <option>Incident</option>
                                    <option>Service Request</option>
                                </select>

                            </div>

                            <div className="col-md-6">

                                <label className="form-label">
                                    Priority
                                </label>

                                <select
                                    name="priority"
                                    className="form-select"
                                    value={form.priority}
                                    onChange={handleChange}
                                >

                                    {[
                                        'Low',
                                        'Medium',
                                        'High',
                                        'Critical'
                                    ].map(priority => (

                                        <option key={priority}>
                                            {priority}
                                        </option>

                                    ))}

                                </select>

                            </div>

                            <div className="col-12">

                                <label className="form-label">
                                    Category
                                </label>

                                <select
                                    name="category_id"
                                    className="form-select"
                                    value={form.category_id}
                                    onChange={handleChange}
                                    required
                                >

                                    <option value="">
                                        Select a category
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

                            </div>

                            {selectedCategory && (

                                <div className="col-12">

                                    <div className="alert alert-info">

                                        <strong>
                                            Recommended department:
                                        </strong>

                                        {' '}

                                        {selectedCategory.department_name}

                                        <div className="mt-1">

                                            {selectedCategory.description}

                                        </div>

                                    </div>

                                </div>

                            )}

                            <div className="col-12">

                                <label className="form-label">
                                    Subject
                                </label>

                                <input
                                    name="title"
                                    className="form-control"
                                    value={form.title}
                                    onChange={handleChange}
                                    maxLength={200}
                                    required
                                />

                            </div>

                            <div className="col-12">

                                <label className="form-label">
                                    Description
                                </label>

                                <textarea
                                    name="description"
                                    className="form-control"
                                    rows={6}
                                    maxLength={10000}
                                    value={form.description}
                                    onChange={handleChange}
                                    placeholder="Describe the issue you are experiencing..."
                                    required
                                />

                            </div>

                            <div className="col-12">

                                <button
                                    className="btn btn-primary"
                                    disabled={loading}
                                >
                                    {loading
                                        ? 'Submitting...'
                                        : 'Submit ticket'}
                                </button>

                            </div>

                        </div>

                    </form>

                )}

            </div>

        </>
    )
}
