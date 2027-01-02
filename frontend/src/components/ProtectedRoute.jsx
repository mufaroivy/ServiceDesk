'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({children, allowedRoles}) {
    const {user, authReady, restoreError, retryRestore, logout} = useAuth();
    const router = useRouter();
    const permitted = user && (!allowedRoles || allowedRoles.includes(user.role_name));
    useEffect(() => {
        if (!authReady || restoreError) return;
        if (!user) router.replace('/login');
        else if (!permitted) router.replace('/dashboard');
    }, [user, permitted, authReady, restoreError, router]);
    if (!authReady) return <div className="p-4 text-center" role="status">Restoring your session…</div>;
    if (restoreError) return <div className="p-4 text-center"><p role="alert">{restoreError}</p><button type="button" className="btn btn-primary me-2" onClick={retryRestore}>Try again</button><button type="button" className="btn btn-outline-secondary" onClick={logout}>Sign in again</button></div>;
    return permitted ? children : null;
}
