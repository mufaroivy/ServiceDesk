'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext';

export default function Profile() {

    const {
        user,
        updateProfile,
        changePassword
    } = useAuth();

    const router = useRouter();

    const [profile, setProfile] = useState({
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        phone_number: user.phone_number || '',
        current_password: ''
    });

    const [passwords, setPasswords] = useState({
        current_password: '',
        new_password: '',
        confirm_password: ''
    });

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [passwordError, setPasswordError] = useState('');

    function handleProfileChange(event) {

        setProfile(previous => ({
            ...previous,
            [event.target.name]: event.target.value
        }));

    }

    function handlePasswordChange(event) {

        setPasswords(previous => ({
            ...previous,
            [event.target.name]: event.target.value
        }));

    }

    async function saveProfile(event) {

        event.preventDefault();

        setError('');
        setSuccess('');
        setLoading(true);

        try {

            const response = await updateProfile(profile);

            setProfile(previous => ({
                ...previous,
                current_password: ''
            }));

            setSuccess(response.message);

        } catch (error) {

            setError(
                error.response?.data?.message ||
                'Unable to update profile'
            );

        } finally {

            setLoading(false);
        }
    }

    async function savePassword(event) {

    event.preventDefault();

    setPasswordError('');

    if (
        passwords.new_password !==
        passwords.confirm_password
    ) {
        setPasswordError('Passwords do not match');
        return;
    }

    setLoading(true);

    try {

        await changePassword(passwords);

router.replace('/login');

    } catch (error) {

        setPasswordError(
            error.response?.data?.message ||
            'Unable to change password'
        );

    } finally {

        setLoading(false);

    }
}

    const profileFields = [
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
            name: 'email',
            label: 'Email address',
            type: 'email'
        },
        {
            name: 'phone_number',
            label: 'Phone number (optional)',
            type: 'tel'
        }
    ];

    return (

        <div className="container-fluid px-0">

            <h2 className="fw-bold mb-1">
                My Profile
            </h2>

            <p className="text-secondary mb-4">
                Manage your account and security settings.
            </p>

            {error && (
                <div className="alert alert-danger" role="alert">
                    {error}
                </div>
            )}

            {success && (
                <div className="alert alert-success" role="status">
                    {success}
                </div>
            )}

            <div className="row g-4">

                {/* Personal information */}

                <div className="col-lg-7">

                    <div className="card border-0 shadow-sm p-4">

                        <h5 className="fw-bold mb-4">
                            Personal information
                        </h5>

                        <form onSubmit={saveProfile}>

                            <div className="row">

                                {profileFields.map(field => (

                                    <div
                                        className="col-md-6 mb-3"
                                        key={field.name}
                                    >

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
                                            className="form-control"
                                            value={profile[field.name]}
                                            onChange={handleProfileChange}
                                            required={
                                                field.name !== 'phone_number'
                                            }
                                            readOnly={
                                                field.name === 'email' &&
                                                user.roles.includes(
                                                    'Super Administrator'
                                                )
                                            }
                                        />

                                    </div>

                                ))}

                            </div>

                            <div className="mb-3">

                                <label className="form-label">
                                    Employee number
                                </label>

                                <input
                                    className="form-control"
                                    value={user.employee_number || ''}
                                    readOnly
                                />

                            </div>

                            <div className="mb-4">

                                <label
                                    className="form-label"
                                    htmlFor="profile-password"
                                >
                                    Confirm your current password
                                </label>

                                <input
                                    id="profile-password"
                                    name="current_password"
                                    type="password"
                                    className="form-control"
                                    value={profile.current_password}
                                    onChange={handleProfileChange}
                                    autoComplete="current-password"
                                    required
                                />

                            </div>

                            <button
                                type="submit"
                                className="btn btn-primary"
                                disabled={loading}
                            >
                                Save changes
                            </button>

                        </form>

                    </div>

                </div>

                {/* Assigned roles */}

                <div className="col-lg-5">

                    <div className="card border-0 shadow-sm p-4 mb-4">

                        <h5 className="fw-bold">
                            Assigned roles
                        </h5>

                        <p className="text-secondary small">
                            Your roles are managed by authorized administrators.
                        </p>

                        <div className="d-flex flex-wrap gap-2">

                            {user.roles.map(role => (

                                <span
                                    key={role}
                                    className="badge text-bg-primary"
                                >
                                    {role}
                                </span>

                            ))}

                        </div>

                        <hr />

                        <small className="text-secondary">
                            Email notifications
                        </small>

                        <div className="fw-semibold">

                            {user.email_notifications_enabled
                                ? 'Enabled'
                                : 'Disabled'}

                        </div>

                    </div>

                    {/* Change password */}

                    <div className="card border-0 shadow-sm p-4">

                        <h5 className="fw-bold mb-3">
                            Change password
                        </h5>
                        {passwordError && (
    <div className="alert alert-danger" role="alert">
        {passwordError}
    </div>
)}

                        <form onSubmit={savePassword}>

                            {[
                                {
                                    name: 'current_password',
                                    label: 'Current password'
                                },
                                {
                                    name: 'new_password',
                                    label: 'New password'
                                },
                                {
                                    name: 'confirm_password',
                                    label: 'Confirm new password'
                                }
                            ].map(field => (

                                <div className="mb-3" key={field.name}>

                                    <label
                                        className="form-label"
                                        htmlFor={`security-${field.name}`}
                                    >
                                        {field.label}
                                    </label>

                                    <input
                                        id={`security-${field.name}`}
                                        name={field.name}
                                        type="password"
                                        className="form-control"
                                        value={passwords[field.name]}
                                        onChange={handlePasswordChange}
                                        autoComplete={
                                            field.name === 'current_password'
                                                ? 'current-password'
                                                : 'new-password'
                                        }
                                        required
                                    />

                                </div>

                            ))}

                            <p className="small text-secondary">
                                At least 6 characters, including an uppercase
                                letter, lowercase letter, number and
                                special character.
                            </p>

                            <button
                                type="submit"
                                className="btn btn-outline-primary w-100"
                                disabled={loading}
                            >
                                Update password
                            </button>

                        </form>

                    </div>

                </div>

            </div>

        </div>

    );
}