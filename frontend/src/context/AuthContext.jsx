'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import api, { setAuthToken, setActiveRole } from '../api/api';

const AuthContext = createContext(null);
const SESSION_KEY = 'servicedesk.session.v1';

function readSession() {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); }
    catch { return null; }
}
function saveSession(value) {
    try {
        if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
        else sessionStorage.removeItem(SESSION_KEY);
    } catch { /* blocked browser storage: in-memory login still works */ }
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [authReady, setAuthReady] = useState(false);
    const [restoreError, setRestoreError] = useState('');
    const [retry, setRetry] = useState(0);
    const tokenRef = useRef(null);

    function logout() {
        tokenRef.current = null;
        setAuthToken(null);
        setActiveRole(null);
        saveSession(null);
        setUser(null);
        setRestoreError('');
        setAuthReady(true);
    }

    useEffect(() => {
        const interceptor = api.interceptors.response.use(response => response, error => {
            // Ignore stale requests belonging to another session and public auth endpoints.
            const path = error.config?.url || '';
            const publicAuth = /\/auth\/(login|register|forgot-password|reset-password)$/.test(path);
            const sent = error.config?.headers?.Authorization;
            if (!publicAuth && error.response?.status === 401 && tokenRef.current &&
                sent === 'Bearer ' + tokenRef.current) logout();
            return Promise.reject(error);
        });
        return () => api.interceptors.response.eject(interceptor);
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        const session = readSession();
        setAuthReady(false);
        setRestoreError('');
        if (!session?.token || typeof session.token !== 'string') {
            logout();
            return () => controller.abort();
        }
        tokenRef.current = session.token;
        setAuthToken(session.token);
        setActiveRole(typeof session.role === 'string' ? session.role : null);
        async function restore() {
            try {
                let response;
                try {
                    response = await api.get('/auth/me', {signal: controller.signal});
                } catch (error) {
                    if (error.response?.status !== 403 || controller.signal.aborted) throw error;
                    // The saved role may have been removed. Ask the server for its default.
                    setActiveRole(null);
                    response = await api.get('/auth/me', {signal: controller.signal});
                }
                if (controller.signal.aborted || tokenRef.current !== session.token) return;
                const current = response.data.user;
                setActiveRole(current.active_role);
                saveSession({token: session.token, role: current.active_role});
                setUser(current);
                setAuthReady(true);
            } catch (error) {
                if (controller.signal.aborted) return;
                if (error.response?.status === 401 || error.response?.status === 403) logout();
                else {
                    // Don't destroy a valid session on a Render cold start or network failure.
                    setRestoreError('Unable to restore your session. Check your connection and try again.');
                    setAuthReady(true);
                }
            }
        }
        restore();
        return () => controller.abort();
    }, [retry]);

    async function login(email, password) {
        const response = await api.post('/auth/login', {email, password});
        const {token, user: current} = response.data;
        tokenRef.current = token;
        setAuthToken(token);
        setActiveRole(current.active_role);
        saveSession({token, role: current.active_role});
        setUser(current);
        setRestoreError('');
        setAuthReady(true);
        return current;
    }
    async function register(userData) {
        return (await api.post('/auth/register', userData)).data;
    }
    async function switchRole(role) {
        if (!user?.roles?.includes(role)) throw new Error('You are not authorized to use this role');
        const response = await api.get('/auth/me', {headers: {'X-Active-Role': role}});
        const current = response.data.user;
        setActiveRole(current.active_role);
        if (tokenRef.current) saveSession({token: tokenRef.current, role: current.active_role});
        setUser(current);
        return current;
    }
    function hasRole(role) { return Boolean(user?.roles?.includes(role)); }
    async function updateProfile(profileData) {
        const response = await api.patch('/auth/profile', profileData);
        setUser(previous => ({...previous, ...response.data.user}));
        return response.data;
    }
    async function changePassword(passwordData) {
        const response = await api.patch('/auth/password', passwordData);
        try { sessionStorage.setItem('passwordChanged', 'true'); } catch {}
        logout();
        return response.data;
    }
    return <AuthContext.Provider value={{user, authReady, restoreError, retryRestore: () => setRetry(v => v + 1), login, register, logout, switchRole, hasRole, updateProfile, changePassword}}>{children}</AuthContext.Provider>;
}
export function useAuth() { return useContext(AuthContext); }
