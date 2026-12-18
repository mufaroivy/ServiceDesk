'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({
    children,
    allowedRoles
}) {

    const { user } = useAuth();
    const router = useRouter();

    const permitted =
        user &&
        (!allowedRoles ||
            allowedRoles.includes(user.role_name));

    useEffect(() => {

        if (!user) {
            router.replace('/login');
        } else if (!permitted) {
            router.replace('/dashboard');
        }

    }, [user, permitted, router]);

    if (!permitted) {
        return null;
    }

    return children;
}