import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Login() {

    const { login, user } = useAuth()
    const navigate = useNavigate()

    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    async function handleSubmit(event) {

        event.preventDefault()

        setError('')
        setLoading(true)

        try {

            await login(email, password)

            navigate('/dashboard')

        } catch (error) {

            setError(
                error.response?.data?.message ||
                'Unable to connect to Service Desk.'
            )

        } finally {

            setLoading(false)
        }
    }

    if (user) {
        return <Navigate to="/dashboard" replace />
    }

    return (
        <div className="auth-page">

            <div className="auth-brand">

                <div className="brand-logo">
                    <i className="bi bi-headset"></i>
                </div>

                <h1>Service Desk</h1>

                <h3>Intelligent IT service management.</h3>

                <p>
                    Report incidents, request IT support
                    and track resolutions through one
                    centralized platform.
                </p>

                <div className="brand-features">

                    <p>
                        <i className="bi bi-check-circle"></i>
                        Centralized ticket management
                    </p>

                    <p>
                        <i className="bi bi-check-circle"></i>
                        Real-time incident tracking
                    </p>

                    <p>
                        <i className="bi bi-check-circle"></i>
                        Intelligent support assistance
                    </p>

                    <p>
                        <i className="bi bi-check-circle"></i>
                        Departmental performance insights
                    </p>

                </div>

                <small>IT Service Management Platform</small>

            </div>

            <div className="auth-content">

                <div className="auth-form">

                    <div className="eyebrow">
                        EMPLOYEE PORTAL
                    </div>

                    <h2>Welcome back</h2>

                    <p className="text-secondary mb-4">
                        Sign in to your Service Desk account.
                    </p>

                    {error && (
                        <div className="alert alert-danger">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>

                        <div className="mb-3">

                            <label className="form-label">
                                Email address
                            </label>

                            <input
                                type="email"
                                className="form-control"
                                placeholder="name@company.com"
                                value={email}
                                onChange={event =>
                                    setEmail(event.target.value)
                                }
                                required
                            />

                        </div>

                        <div className="mb-4">

                            <label className="form-label">
                                Password
                            </label>

                            <div className="input-group">

                                <input
                                    type={showPassword
                                        ? 'text'
                                        : 'password'}
                                    className="form-control"
                                    placeholder="Enter your password"
                                    value={password}
                                    onChange={event =>
                                        setPassword(event.target.value)
                                    }
                                    required
                                />

                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    aria-label="Toggle password visibility"
                                    onClick={() =>
                                        setShowPassword(!showPassword)
                                    }
                                >
                                    <i className={
                                        showPassword
                                            ? 'bi bi-eye-slash'
                                            : 'bi bi-eye'
                                    }></i>
                                </button>

                            </div>

                        </div>

                        <button
                            type="submit"
                            className="btn btn-primary w-100"
                            disabled={loading}
                        >
                            {loading
                                ? 'Signing in...'
                                : 'Sign in'}
                        </button>

                    </form>

                    <p className="text-center mt-4">

                        Don't have an account?{' '}

                        <Link to="/register">
                            Register
                        </Link>

                    </p>

                </div>

            </div>

        </div>
    )
}
