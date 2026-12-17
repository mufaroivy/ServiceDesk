import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Register() {

    const { register } = useAuth()
    const navigate = useNavigate()

    const [form, setForm] = useState({
        first_name: '',
        last_name: '',
        email: '',
        employee_number: '',
        password: '',
        confirm_password: ''
    })

    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    function handleChange(event) {

        setForm(previous => ({
            ...previous,
            [event.target.name]: event.target.value
        }))
    }

    async function handleSubmit(event) {

        event.preventDefault()

        setError('')

        if (form.password !== form.confirm_password) {
            setError('Passwords do not match.')
            return
        }

        setLoading(true)

        try {

            await register({
                first_name: form.first_name,
                last_name: form.last_name,
                email: form.email,
                employee_number: form.employee_number,
                password: form.password
            })

            navigate('/login')

        } catch (error) {

            setError(
                error.response?.data?.message ||
                'Registration failed.'
            )

        } finally {

            setLoading(false)
        }
    }

    const fields = [
        {
            name: 'first_name',
            label: 'First name',
            type: 'text'
        },
        {
            name: 'last_name',
            label: 'Last name',
            type: 'text'
        },
        {
            name: 'employee_number',
            label: 'Employee number',
            type: 'text'
        },
        {
            name: 'email',
            label: 'Email address',
            type: 'email'
        },
        {
            name: 'password',
            label: 'Password',
            type: 'password'
        },
        {
            name: 'confirm_password',
            label: 'Confirm password',
            type: 'password'
        }
    ]

    return (
        <div className="registration-page">

            <div className="registration-card">

                <div className="text-center mb-4">

                    <i className="bi bi-headset text-primary fs-1"></i>

                    <h2>Create your account</h2>

                    <p className="text-secondary">
                        Register to access IT support.
                    </p>

                </div>

                {error && (
                    <div className="alert alert-danger">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit}>

                    {fields.map(field => (

                        <div className="mb-3" key={field.name}>

                            <label className="form-label">
                                {field.label}
                            </label>

                            <input
                                name={field.name}
                                type={field.type}
                                value={form[field.name]}
                                onChange={handleChange}
                                className="form-control"
                                minLength={
                                    field.type === 'password'
                                        ? 8
                                        : undefined
                                }
                                required
                            />

                        </div>

                    ))}

                    <button
                        className="btn btn-primary w-100"
                        disabled={loading}
                    >
                        {loading
                            ? 'Creating account...'
                            : 'Create account'}
                    </button>

                </form>

                <p className="text-center mt-4 mb-0">

                    Already registered?{' '}

                    <Link to="/login">Sign in</Link>

                </p>

            </div>

        </div>
    )
}
