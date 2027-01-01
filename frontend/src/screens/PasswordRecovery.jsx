'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';

export default function PasswordRecovery({ mode }) {
    const reset = mode === 'reset';
    const router = useRouter();
    const { logout } = useAuth();
    const initialized = useRef(false);
    const noticeRef = useRef(null);
    const [token, setToken] = useState('');
    const [ready, setReady] = useState(!reset);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [visible, setVisible] = useState(false);
    const [pending, setPending] = useState(false);
    const [success, setSuccess] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        if (!reset || initialized.current) return;
        initialized.current = true;
        const fragment = new URLSearchParams(window.location.hash.slice(1));
        const value = fragment.get('token') || '';
        if (/^[a-f0-9]{64}$/.test(value)) setToken(value);
        else setError('This reset link is invalid or has expired. Request a new link.');
        if (window.location.hash) {
            window.history.replaceState(window.history.state, '',
                window.location.pathname + window.location.search);
        }
        setReady(true);
    }, [reset]);

    useEffect(() => {
        if (!success && !error) return;
        noticeRef.current?.scrollIntoView({
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
            block: 'nearest'
        });
    }, [success, error]);

    async function submit(event) {
        event.preventDefault();
        if (pending) return;
        setError('');
        setSuccess('');
        if (reset && !token) {
            setError('This reset link is invalid. Request a new link.');
            return;
        }
        if (reset && password !== confirm) {
            setError('Passwords do not match.');
            return;
        }
        setPending(true);
        try {
            if (reset) {
                await api.post('/auth/reset-password', {
                    token, new_password: password, confirm_password: confirm
                });
                setToken('');
                setPassword('');
                setConfirm('');
                logout();
                sessionStorage.setItem('passwordChanged', 'true');
                router.replace('/login');
            } else {
                const response = await api.post('/auth/forgot-password', { email });
                setSuccess(response.data.message);
            }
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to connect to Service Desk. Please try again.');
        } finally {
            setPending(false);
        }
    }

    return (
        <div className="auth-page">
            <div className="auth-brand">
                <div className="brand-logo"><i className="bi bi-headset" /></div>
                <h1>Service Desk</h1>
                <h3>Account recovery</h3>
                <p>Securely regain access to your Service Desk account.</p>
            </div>
            <div className="auth-content">
                <div className="auth-form">
                    <h2>{reset ? 'Create a new password' : 'Forgot password?'}</h2>
                    <p className="text-secondary mb-4">
                        {reset ? 'Choose a new password for your account.' : 'Enter your registered email address to request a reset link.'}
                    </p>
                    {success && <div ref={noticeRef} role="status" className="alert alert-success"><i className="bi bi-check-circle me-2" />{success}</div>}
                    {error && <div ref={noticeRef} role="alert" className="alert alert-danger">{error}</div>}
                    {!ready ? <p role="status">Checking reset link…</p> : (
                        (!reset || token) && (
                            <form onSubmit={submit}>
                                {!reset ? (
                                    <div className="mb-3">
                                        <label className="form-label" htmlFor="recovery-email">Email address</label>
                                        <input id="recovery-email" type="email" autoComplete="email" maxLength={255}
                                            className="form-control" value={email} onChange={e => setEmail(e.target.value)} required disabled={pending} />
                                    </div>
                                ) : (
                                    <>
                                        <div className="mb-3">
                                            <label htmlFor="recovery-password" className="form-label">New password</label>
                                            <div className="input-group">
                                                <input id="recovery-password" type={visible ? 'text' : 'password'} className="form-control"
                                                    autoComplete="new-password" value={password} minLength={6} maxLength={72}
                                                    onChange={e => setPassword(e.target.value)} required disabled={pending} />
                                                <button type="button" className="btn btn-outline-secondary"
                                                    aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
                                                    <i className={visible ? 'bi bi-eye-slash' : 'bi bi-eye'} />
                                                </button>
                                            </div>
                                            <small className="text-secondary">At least 6 characters, with uppercase, lowercase, number and special character.</small>
                                        </div>
                                        <div className="mb-3">
                                            <label htmlFor="recovery-confirm" className="form-label">Confirm new password</label>
                                            <input id="recovery-confirm" type={visible ? 'text' : 'password'} className="form-control"
                                                autoComplete="new-password" value={confirm} minLength={6} maxLength={72}
                                                onChange={e => setConfirm(e.target.value)} required disabled={pending} />
                                        </div>
                                    </>
                                )}
                                <button className="btn btn-primary w-100" type="submit" disabled={pending}>
                                    {pending ? 'Please wait…' : reset ? 'Reset password' : 'Send reset link'}
                                </button>
                            </form>
                        )
                    )}
                    {reset && <p className="text-center mt-3"><Link href="/forgot-password">Request a new reset link</Link></p>}
                    <p className="text-center mt-4"><Link href="/login"><i className="bi bi-arrow-left me-2" />Back to login</Link></p>
                    <footer className="text-center text-secondary small mt-4">© 2026 Mufaro Muzunze. All rights reserved.</footer>
                </div>
            </div>
        </div>
    );
}
