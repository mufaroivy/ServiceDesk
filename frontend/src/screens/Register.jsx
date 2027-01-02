'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import { normalizeEmail } from '../utils/emailValidation.mjs';

export default function Register() {

    const { register } = useAuth();
    const router = useRouter();

    const [form, setForm] = useState({
        first_name: '',
        last_name: '',
        email: '',
        confirm_email: '',
        employee_number: '',
        password: '',
        confirm_password: ''
    });

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    const passwordRules = [
    {
        label: 'At least 6 characters',
        valid: form.password.length >= 6
    },
    {
        label: 'One uppercase letter',
        valid: /[A-Z]/.test(form.password)
    },
    {
        label: 'One lowercase letter',
        valid: /[a-z]/.test(form.password)
    },
    {
        label: 'One number',
        valid: /[0-9]/.test(form.password)
    },
    {
        label: 'One special character',
        valid: /[^A-Za-z0-9\s]/.test(form.password)
    }
];

    const validPassword = passwordRules.every(
        rule => rule.valid
    );

    const validEmail = Boolean(normalizeEmail(form.email));
    const emailsMatch = validEmail && normalizeEmail(form.confirm_email) === normalizeEmail(form.email);

    const passwordsMatch =
        form.password === form.confirm_password;

    function handleChange(event) {

        setForm(previous => ({
            ...previous,
            [event.target.name]: event.target.value
        }));

        setError('');
    }

    async function handleSubmit(event) {

        event.preventDefault();
        setError('');
        if (loading) return;
        if (!validEmail || !emailsMatch) {
            setError('Enter a valid email address and ensure both email fields match.');
            return;
        }

        if (!validPassword) {

            setError(
                'Please meet all password requirements.'
            );

            return;
        }

        if (!passwordsMatch) {

            setError('Passwords do not match.');
            return;
        }

        setLoading(true);

        try {

            await register({
                first_name: form.first_name,
                last_name: form.last_name,
                email: normalizeEmail(form.email),
                confirm_email: normalizeEmail(form.confirm_email),
                employee_number: form.employee_number,
                password: form.password
            });

            router.push('/login');

        } catch (error) {

            setError(
                error.response?.data?.message ||
                'Registration failed.'
            );

        } finally {

            setLoading(false);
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
        { name: 'confirm_email', label: 'Confirm email address', type: 'email' }
    ];

    return (

        <div className="registration-page">

            <div className="registration-card">

                <div className="text-center mb-4">

                    <i className="bi bi-headset text-primary fs-1"></i>

                    <h2>Welcome</h2>

                    <p className="text-secondary">
                        Create your account to access IT support.
                    </p>

                </div>

                {error && (
                    <div className="alert alert-danger" role="alert">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit}>

                    {fields.map(field => (

                        <div className="mb-3" key={field.name}>

                            <label
                                className="form-label"
                                htmlFor={field.name}
                            >
                                {field.label}
                            </label>

                            <input
                                id={field.name}
                                name={field.name}
                                type={field.type}
                                value={form[field.name]}
                                onChange={handleChange}
                                className="form-control"
                                aria-invalid={field.name === 'email' ? Boolean(form.email && !validEmail) : field.name === 'confirm_email' ? Boolean(form.confirm_email && !emailsMatch) : undefined}
                                autoComplete={field.name === 'email' ? 'email' : field.name === 'confirm_email' ? 'off' : undefined}
                                maxLength={field.type === 'email' ? 254 : 50}
                                disabled={loading}
                                required
                            />
                            {field.name === 'email' && form.email && !validEmail && (
                                <small className="text-danger">Enter a valid email address.</small>
                            )}
                            {field.name === 'confirm_email' && form.confirm_email && !emailsMatch && (
                                <small className="text-danger">Email addresses do not match.</small>
                            )}

                        </div>

                    ))}

                    {/* Password */}

                    <div className="mb-3">

                        <label
                            className="form-label"
                            htmlFor="password"
                        >
                            Password
                        </label>

                        <div className="input-group">

                            <input
                                id="password"
                                name="password"
                                type={
                                    showPassword
                                        ? 'text'
                                        : 'password'
                                }
                                value={form.password}
                                onChange={handleChange}
                                className="form-control"
                                autoComplete="new-password"
                                minLength={6}
                                required
                            />

                            <button
                                className="btn btn-outline-secondary"
                                type="button"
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

                    {/* Live password requirements */}

                    <div className="bg-light rounded p-3 mb-3">

                        <small className="fw-semibold">
                            Password requirements
                        </small>

                        {passwordRules.map(rule => (

                            <div
                                key={rule.label}
                                className={
                                    'd-flex align-items-center gap-2 mt-2 small ' +
                                    (
                                        rule.valid
                                            ? 'text-success'
                                            : 'text-secondary'
                                    )
                                }
                            >

                                <i className={
                                    rule.valid
                                        ? 'bi bi-check-circle-fill'
                                        : 'bi bi-circle'
                                }></i>

                                {rule.label}

                            </div>

                        ))}

                    </div>

                    {/* Confirm password */}

                    <div className="mb-3">

                        <label
                            className="form-label"
                            htmlFor="confirm_password"
                        >
                            Confirm password
                        </label>

                        <input
                            id="confirm_password"
                            name="confirm_password"
                            type={
                                showPassword
                                    ? 'text'
                                    : 'password'
                            }
                            value={form.confirm_password}
                            onChange={handleChange}
                            className={
                                'form-control ' +
                                (
                                    form.confirm_password
                                        ? passwordsMatch
                                            ? 'is-valid'
                                            : 'is-invalid'
                                        : ''
                                )
                            }
                            autoComplete="new-password"
                            minLength={6}
                            required
                        />

                        {form.confirm_password && (

                            <small className={
                                passwordsMatch
                                    ? 'text-success'
                                    : 'text-danger'
                            }>

                                {passwordsMatch
                                    ? 'Passwords match'
                                    : 'Passwords do not match'}

                            </small>

                        )}

                    </div>

                    <button
                        type="submit"
                        className="btn btn-primary w-100"
                        disabled={
                            loading || !validEmail || !emailsMatch || !form.first_name.trim() || !form.last_name.trim() || !form.employee_number.trim() ||
                            !validPassword ||
                            !passwordsMatch
                        }
                    >

                        {loading
                            ? 'Creating account...'
                            : 'Create account'}

                    </button>

                </form>

                <p className="text-center mt-4 mb-0">

                    Already registered?{' '}

                    <Link href="/login">
                        Sign in
                    </Link>

                </p>

                <footer className="text-center text-secondary small mt-4">

                    © 2026 Mufaro Muzunze. All rights reserved.

                </footer>

            </div>

        </div>
    );
}