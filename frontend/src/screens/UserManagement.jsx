'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';

const DEPARTMENT_ROLES = new Set(['IT Personnel', 'IT Department Manager']);

const EMPTY_FILTERS = {
    search: '',
    role: '',
    department_id: ''
};

export default function UserManagement() {
    const { user } = useAuth();

    const activeRole =
        user?.active_role || user?.role_name;

    const allowed = [
        'Super Administrator',
        'Service Administrator'
    ].includes(activeRole);

    const [users, setUsers] = useState([]);
    const [departments, setDepartments] = useState([]);
    const [manageableRoles, setManageableRoles] = useState([]);

    const [filters, setFilters] = useState(EMPTY_FILTERS);
    const [appliedFilters, setAppliedFilters] =
        useState(EMPTY_FILTERS);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [refresh, setRefresh] = useState(0);

    const [selectedUser, setSelectedUser] = useState(null);
    const [action, setAction] = useState('grant');
    const [selectedRole, setSelectedRole] = useState('');
    const [departmentId, setDepartmentId] = useState('');
    const [rolePanelRequest, setRolePanelRequest] = useState(0);
    const rolePanelRef = useRef(null);
    const roleHeadingRef = useRef(null);
    const successRef = useRef(null);
    const errorRef = useRef(null);
    const departmentRequired =
        action === 'grant' && DEPARTMENT_ROLES.has(selectedRole);

    // Run after React has mounted the selected user's management panel.
    useEffect(() => {
        if (!allowed || !selectedUser || !rolePanelRef.current) return;

        const frame = window.requestAnimationFrame(() => {
            const reduceMotion = window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches;
            roleHeadingRef.current?.focus({ preventScroll: true });
            rolePanelRef.current?.scrollIntoView({
                behavior: reduceMotion ? 'instant' : 'smooth',
                block: 'start'
            });
        });

        return () => window.cancelAnimationFrame(frame);
    }, [allowed, selectedUser, rolePanelRequest]);

    // Keep update results visible even when the user has scrolled down.
    useEffect(() => {
        if (!allowed || (!error && !success)) return;

        const frame = window.requestAnimationFrame(() => {
            const target = error ? errorRef.current : successRef.current;
            const reduceMotion = window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches;
            target?.scrollIntoView({
                behavior: reduceMotion ? 'instant' : 'smooth',
                block: 'nearest'
            });
        });

        return () => window.cancelAnimationFrame(frame);
    }, [allowed, error, success]);

    useEffect(() => {
        if (!allowed) return;

        const controller = new AbortController();

        async function loadUsers() {
            setLoading(true);
            setError('');

            try {
                const response = await api.get(
                    '/user-management',
                    {
                        params: {
                            ...appliedFilters,
                            page
                        },
                        signal: controller.signal
                    }
                );

                setUsers(response.data.users || []);

                setDepartments(
                    response.data.departments || []
                );

                setManageableRoles(
                    response.data.manageableRoles || []
                );

                setHasMore(response.data.hasMore);

            } catch (err) {
                if (controller.signal.aborted) return;

                setUsers([]);

                setError(
                    err.response?.data?.message ||
                    'Failed to load registered users.'
                );

            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        loadUsers();

        return () => controller.abort();

    }, [
        allowed,
        activeRole,
        appliedFilters,
        page,
        refresh
    ]);

    useEffect(() => {
        setSelectedUser(null);
        setSuccess('');
        setPage(1);
    }, [activeRole]);

    function updateFilter(event) {
        const { name, value } = event.target;

        setFilters(previous => ({
            ...previous,
            [name]: value
        }));
    }

    function applyFilters(event) {
        event.preventDefault();

        setPage(1);
        setAppliedFilters({ ...filters });
        setSelectedUser(null);
        setSuccess('');
    }

    function resetFilters() {
        setFilters({ ...EMPTY_FILTERS });
        setAppliedFilters({ ...EMPTY_FILTERS });
        setSelectedUser(null);
        setPage(1);
        setSuccess('');
        setError('');
    }

    function openRoleManagement(targetUser) {
        setSelectedUser(targetUser);
        setRolePanelRequest(value => value + 1);
        setAction('grant');
        setSelectedRole('');
        setDepartmentId(
            String(targetUser.department_id || '')
        );
        setError('');
        setSuccess('');
    }

    function closeRoleManagement() {
        setSelectedUser(null);
        setSelectedRole('');
        setDepartmentId('');
        setError('');
    }

    async function saveRole(event) {
        event.preventDefault();

        setError('');
        setSuccess('');

        if (!selectedUser || !selectedRole) {
            setError('Please select a role.');
            return;
        }

        if (
            departmentRequired &&
            !departments.some(department =>
                String(department.department_id) === departmentId
            )
        ) {
            setError('Please select an IT department.');
            return;
        }

        if (
            action === 'revoke' &&
            !selectedUser.roles.includes(selectedRole)
        ) {
            setError('This user does not hold the selected role.');
            return;
        }

        setSaving(true);

        try {
            const response = await api.patch(
                `/user-management/${selectedUser.user_id}/roles`,
                {
                    role_name: selectedRole,
                    action,
                    department_id:
                        departmentRequired ? Number(departmentId) : null
                }
            );

            setSuccess(response.data.message);

            setSelectedUser(null);
            setSelectedRole('');
            setDepartmentId('');

            setRefresh(value => value + 1);

        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Unable to update user permissions.'
            );
        } finally {
            setSaving(false);
        }
    }

    function roleBadge(role) {
        switch (role) {
            case 'Super Administrator':
                return 'bg-warning-subtle text-warning-emphasis';

            case 'Service Administrator':
                return 'bg-primary-subtle text-primary';

            case 'IT Personnel':
                return 'bg-success-subtle text-success';

            case 'IT Department Manager':
            case 'Head of IT':
                return 'bg-info-subtle text-info-emphasis';

            default:
                return 'bg-secondary-subtle text-secondary';
        }
    }

    if (!allowed) {
        return (
            <div className="alert alert-danger">
                You do not have permission to manage users.
            </div>
        );
    }

    const filterRoles = activeRole === 'Super Administrator'
        ? [
            'Requester',
            'Service Administrator',
            'IT Personnel',
            'IT Department Manager',
            'Head of IT',
            'Super Administrator'
        ]
        : [
            'Requester',
            'IT Personnel'
        ];

    return (
        <div>

            <div className="mb-4">
                <h1 className="h3 fw-bold">
                    User Management
                </h1>

                <p className="text-secondary">
                    Manage registered users, access permissions
                    and IT department assignments.
                </p>
            </div>

            {success && (
                <div ref={successRef} className="alert alert-success" role="status">
                    <i className="bi bi-check-circle me-2"></i>
                    {success}
                </div>
            )}

            {error && !selectedUser && (
                <div ref={errorRef} className="alert alert-danger" role="alert">
                    {error}
                </div>
            )}

            <div className="card border-0 shadow-sm mb-4">
                <div className="card-body p-4">

                    <form onSubmit={applyFilters}>
                        <div className="row g-3">

                            <div className="col-12">

                                <label className="form-label">
                                    Search users
                                </label>

                                <input
                                    className="form-control"
                                    name="search"
                                    value={filters.search}
                                    onChange={updateFilter}
                                    placeholder="Name, email or employee number"
                                />
                            </div>

                            <div className="col-md-6">

                                <label className="form-label">
                                    Role
                                </label>

                                <select
                                    className="form-select"
                                    name="role"
                                    value={filters.role}
                                    onChange={updateFilter}
                                >
                                    <option value="">
                                        All roles
                                    </option>

                                    {filterRoles.map(role => (
                                        <option
                                            key={role}
                                            value={role}
                                        >
                                            {role}
                                        </option>
                                    ))}

                                </select>
                            </div>

                            <div className="col-md-6">

                                <label className="form-label">
                                    Department
                                </label>

                                <select
                                    className="form-select"
                                    name="department_id"
                                    value={filters.department_id}
                                    onChange={updateFilter}
                                >
                                    <option value="">
                                        All departments
                                    </option>

                                    {departments.map(department => (
                                        <option
                                            key={department.department_id}
                                            value={department.department_id}
                                        >
                                            {department.department_name}
                                        </option>
                                    ))}

                                </select>
                            </div>

                        </div>

                        <div className="d-flex gap-2 mt-4">

                            <button
                                type="submit"
                                className="btn btn-primary"
                            >
                                <i className="bi bi-funnel me-2"></i>
                                Apply filters
                            </button>

                            <button
                                type="button"
                                className="btn btn-outline-secondary"
                                onClick={resetFilters}
                            >
                                Reset filters
                            </button>

                        </div>

                    </form>

                </div>
            </div>

            {selectedUser && (
                <div
                    ref={rolePanelRef}
                    className="card border-primary shadow-sm mb-4"
                    style={{ scrollMarginTop: '1rem' }}
                >

                    <div className="card-body p-4">

                        <div className="d-flex
                            justify-content-between
                            align-items-center mb-3">

                            <h5 ref={roleHeadingRef} tabIndex={-1} className="mb-0">
                                Manage roles
                            </h5>

                            <button
                                type="button"
                                className="btn-close"
                                disabled={saving}
                                onClick={closeRoleManagement}
                                aria-label="Close role management"
                            />
                        </div>

                        <div className="bg-light rounded p-3 mb-4">

                            <h6 className="fw-bold mb-1">
                                {selectedUser.first_name}{' '}
                                {selectedUser.last_name}
                            </h6>

                            <div className="text-secondary">
                                {selectedUser.email}
                            </div>

                            <div className="small text-secondary">
                                Employee number: {' '}
                                {selectedUser.employee_number}
                            </div>

                            <div className="d-flex flex-wrap gap-1 mt-3">

                                {selectedUser.roles.map(role => (
                                    <span
                                        key={role}
                                        className={`badge ${roleBadge(role)}`}
                                    >
                                        {role}
                                    </span>
                                ))}

                            </div>

                        </div>

                        {error && (
                            <div ref={errorRef} className="alert alert-danger" role="alert">
                                {error}
                            </div>
                        )}

                        <form onSubmit={saveRole}>
                            <fieldset disabled={saving}>

                                <div className="row g-3">

                                    <div className="col-md-6">

                                        <label className="form-label">
                                            Action
                                        </label>

                                        <select
                                            className="form-select"
                                            value={action}
                                            onChange={event => {
                                                setAction(event.target.value);
                                                setSelectedRole('');
                                            }}
                                        >
                                            <option value="grant">
                                                Grant role / update department
                                            </option>

                                            <option value="revoke">
                                                Revoke role
                                            </option>
                                        </select>
                                    </div>

                                    <div className="col-md-6">

                                        <label className="form-label">
                                            Role
                                        </label>

                                        <select
                                            className="form-select"
                                            value={selectedRole}
                                            onChange={event =>
                                                setSelectedRole(
                                                    event.target.value
                                                )
                                            }
                                            required
                                        >

                                            <option value="">
                                                Select a role
                                            </option>

                                            {manageableRoles
                                                .filter(role =>
                                                    action === 'grant' ||
                                                    selectedUser.roles.includes(role)
                                                )
                                                .map(role => (
                                                    <option
                                                        key={role}
                                                        value={role}
                                                    >
                                                        {role}
                                                    </option>
                                                ))}

                                        </select>

                                    </div>

                                    {departmentRequired && (

                                        <div className="col-12">

                                            <label className="form-label">
                                                IT Department
                                            </label>

                                            <select
                                                className="form-select"
                                                value={departmentId}
                                                onChange={event =>
                                                    setDepartmentId(
                                                        event.target.value
                                                    )
                                                }
                                                required
                                            >

                                                <option value="">
                                                    Select a department
                                                </option>

                                                {departments.map(department => (
                                                    <option
                                                        key={department.department_id}
                                                        value={department.department_id}
                                                    >
                                                        {department.department_name}
                                                    </option>
                                                ))}

                                            </select>

                                        </div>
                                    )}

                                </div>

                                <div className="d-flex gap-2 mt-4">

                                    <button
                                        type="submit"
                                        className={
                                            action === 'revoke'
                                                ? 'btn btn-danger'
                                                : 'btn btn-primary'
                                        }
                                        disabled={
                                            saving ||
                                            !selectedRole ||
                                            (departmentRequired && !departmentId)
                                        }
                                    >
                                        {saving
                                            ? 'Saving...'
                                            : action === 'revoke'
                                                ? 'Revoke role'
                                                : 'Save changes'}
                                    </button>

                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary"
                                        onClick={closeRoleManagement}
                                    >
                                        Cancel
                                    </button>

                                </div>

                            </fieldset>
                        </form>

                    </div>

                </div>
            )}

            <div className="card border-0 shadow-sm">
                <div className="card-body">

                    <h5 className="mb-3">
                        Registered users
                    </h5>

                    {loading ? (
                        <div className="text-center py-5">

                            <div className="spinner-border text-primary">
                            </div>

                            <p className="mt-3">
                                Loading registered users...
                            </p>

                        </div>
                    ) : (

                        <div className="table-responsive">

                            <table className="table table-hover align-middle">

                                <thead className="table-light">
                                    <tr>
                                        <th>User</th>
                                        <th>Employee No.</th>
                                        <th>Department</th>
                                        <th>Roles</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>

                                <tbody>

                                    {users.length === 0 && (
                                        <tr>
                                            <td
                                                colSpan="6"
                                                className="text-center text-secondary py-5"
                                            >
                                                No matching users found.
                                            </td>
                                        </tr>
                                    )}

                                    {users.map(account => (
                                        <tr key={account.user_id}>

                                            <td>
                                                <div className="fw-semibold">
                                                    {account.first_name}{' '}
                                                    {account.last_name}
                                                </div>

                                                <small className="text-secondary">
                                                    {account.email}
                                                </small>
                                            </td>

                                            <td>
                                                {account.employee_number}
                                            </td>

                                            <td>
                                                {account.department_name ||
                                                    'Not allocated'}
                                            </td>

                                            <td>
                                                <div className="d-flex
                                                    flex-wrap gap-1">

                                                    {account.roles.map(role => (
                                                        <span
                                                            key={role}
                                                            className={`badge ${roleBadge(role)}`}
                                                        >
                                                            {role}
                                                        </span>
                                                    ))}

                                                </div>
                                            </td>

                                            <td>
                                                <span className={
                                                    account.is_active
                                                        ? 'badge bg-success-subtle text-success'
                                                        : 'badge bg-danger-subtle text-danger'
                                                }>
                                                    {account.is_active
                                                        ? 'Active'
                                                        : 'Inactive'}
                                                </span>
                                            </td>

                                            <td>
                                                <button
                                                    type="button"
                                                    className="btn btn-sm
                                                        btn-outline-primary"
                                                    disabled={saving}
                                                    onClick={() =>
                                                        openRoleManagement(account)
                                                    }
                                                >
                                                    <i className="bi bi-person-gear me-1"></i>
                                                    Manage roles
                                                </button>
                                            </td>

                                        </tr>
                                    ))}

                                </tbody>

                            </table>

                        </div>
                    )}

                    <div className="d-flex justify-content-between
                        align-items-center mt-3">

                        <button
                            type="button"
                            className="btn btn-outline-secondary"
                            disabled={page === 1 || loading || saving}
                            onClick={() => {
                                setPage(value => value - 1);
                                setSelectedUser(null);
                            }}
                        >
                            Previous
                        </button>

                        <span>Page {page}</span>

                        <button
                            type="button"
                            className="btn btn-outline-secondary"
                            disabled={!hasMore || loading || saving}
                            onClick={() => {
                                setPage(value => value + 1);
                                setSelectedUser(null);
                            }}
                        >
                            Next
                        </button>

                    </div>

                </div>
            </div>

        </div>
    );
}