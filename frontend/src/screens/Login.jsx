'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import { normalizeEmail } from '../utils/emailValidation.mjs';

export default function Login() {

    const { login, user, authReady, restoreError, retryRestore, logout } = useAuth();
    const router = useRouter();

    const [email, setEmail] = useState('');
    const [emailTouched, setEmailTouched] = useState(false);
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [successMessage, setSuccessMessage] = useState('');


    // Redirect authenticated users to the dashboard
    useEffect(() => {

        if (user) {
            router.replace('/dashboard');
        }

    }, [user, router]);


    // Display password change success message
    useEffect(() => {

        if (
            sessionStorage.getItem('passwordChanged') === 'true'
        ) {

            setSuccessMessage(
                'Password changed successfully. Sign in using your new password.'
            );

            sessionStorage.removeItem('passwordChanged');

        }

    }, []);


    // Handle login
    async function handleSubmit(event) {

        event.preventDefault();

        setError('');
        if (!normalizeEmail(email)) {
            setError('Enter a valid email address.');
            return;
        }
        setLoading(true);

        try {

            await login(normalizeEmail(email), password);

            router.replace('/dashboard');

        } catch (error) {

            setError(
                error.response?.data?.message ||
                'Unable to connect to Service Desk.'
            );

        } finally {

            setLoading(false);

        }
    }


    // All React hooks must appear before this return
    if (!authReady) return <div className="p-4 text-center" role="status">Restoring your session…</div>;
    if (restoreError) return <div className="p-4 text-center"><p role="alert">{restoreError}</p><button type="button" className="btn btn-primary me-2" onClick={retryRestore}>Try again</button><button type="button" className="btn btn-outline-secondary" onClick={logout}>Sign in again</button></div>;
    if (user) {
        return null;
    }


    return (

        <div className="auth-page">

            {/* Branding section */}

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

                    {[
                        'Centralized ticket management',
                        'Real-time incident tracking',
                        'Intelligent support assistance',
                        'Departmental performance insights'
                    ].map(feature => (

                        <p key={feature}>

                            <i className="bi bi-check-circle"></i>

                            {feature}

                        </p>

                    ))}

                </div>

                <small>
                    IT Service Management Platform
                </small>

            </div>


            {/* Login section */}

            <div className="auth-content">

                <div className="auth-form">

                    <h2>Welcome</h2>

                    <p className="text-secondary mb-4">

                        Sign in to your Service Desk account.

                    </p>


                    {/* Success message */}

                    {successMessage && (

                        <div
                            className="alert alert-success"
                            role="status"
                        >

                            <i className="bi bi-check-circle-fill me-2"></i>

                            {successMessage}

                        </div>

                    )}


                    {/* Error message */}

                    {error && (

                        <div
                            className="alert alert-danger"
                            role="alert"
                        >

                            {error}

                        </div>

                    )}


                    {/* Login form */}

                    <form onSubmit={handleSubmit}>

                        <div className="mb-3">

                            <label
                                htmlFor="email"
                                className="form-label"
                            >

                                Email address

                            </label>

                            <input
                                id="email"
                                type="email"
                                className="form-control"
                                placeholder="name@company.com"
                                value={email}
                                autoComplete="email"
                                onBlur={() => setEmailTouched(true)}
                                aria-invalid={emailTouched && Boolean(email) && !normalizeEmail(email)}
                                onChange={event =>
                                    setEmail(event.target.value)
                                }
                                required
                            />
                            {emailTouched && email && !normalizeEmail(email) && (
                                <small className="text-danger">Enter a valid email address.</small>
                            )}

                        </div>


                        {/* Password field */}

                        <div className="mb-4">

                            <label
                                htmlFor="password"
                                className="form-label"
                            >

                                Password

                            </label>

                            <div className="input-group">

                                <input
                                    id="password"
                                    type={
                                        showPassword
                                            ? 'text'
                                            : 'password'
                                    }
                                    className="form-control"
                                    placeholder="Enter your password"
                                    value={password}
                                    autoComplete="current-password"
                                    onChange={event =>
                                        setPassword(event.target.value)
                                    }
                                    required
                                />

                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    aria-label={
                                        showPassword
                                            ? 'Hide password'
                                            : 'Show password'
                                    }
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


                        <div className="text-end mb-3">
                            <Link href="/forgot-password">Forgot password?</Link>
                        </div>

                        {/* Login button */}

                        <button
                            type="submit"
                            className="btn btn-primary w-100"
                            disabled={loading || !normalizeEmail(email) || !password}
                        >

                            {loading
                                ? 'Signing in...'
                                : 'Sign in'}

                        </button>

                    </form>


                    {/* Registration link */}

                    <p className="text-center mt-4">

                        Don&apos;t have an account?{' '}

                        <Link href="/register">

                            Register

                        </Link>

                    </p>


                    {/* Copyright footer */}

                    <footer className="text-center text-secondary small mt-4">

                        © 2026 Mufaro Muzunze. All rights reserved.

                    </footer>

                </div>

            </div>

        </div>

    );
}