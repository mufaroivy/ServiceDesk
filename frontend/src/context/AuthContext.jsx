'use client';

import {
    createContext,
    useContext,
    useState
} from 'react';

import api, {
    setAuthToken,
    setActiveRole
} from '../api/api';


const AuthContext = createContext(null);


export function AuthProvider({ children }) {

    const [user, setUser] = useState(null);


    // Log into the application
    async function login(email, password) {

        const response = await api.post('/auth/login', {
            email,
            password
        });

        const { token, user } = response.data;

        setAuthToken(token);
        setActiveRole(user.active_role);
        setUser(user);

        return user;

    }


    // Register a normal Requester account
    async function register(userData) {

        const response = await api.post(
            '/auth/register',
            userData
        );

        return response.data;

    }


    // Switch between roles assigned to the same user
    async function switchRole(role) {

        if (!user || !user.roles.includes(role)) {

            throw new Error(
                'You are not authorized to use this role'
            );

        }

        // Ask Express to verify the requested role
        const response = await api.get('/auth/me', {
            headers: {
                'X-Active-Role': role
            }
        });

        const updatedUser = response.data.user;

        // Only change the active role after validation
        setActiveRole(updatedUser.active_role);
        setUser(updatedUser);

        return updatedUser;

    }


    // Check whether the account holds a particular role
    function hasRole(role) {

        return Boolean(
            user?.roles?.includes(role)
        );

    }
    async function updateProfile(profileData) {

    const response = await api.patch(
        '/auth/profile',
        profileData
    );

    setUser(previous => ({
        ...previous,
        ...response.data.user
    }));

    return response.data;
}


async function changePassword(passwordData) {

    const response = await api.patch(
        '/auth/password',
        passwordData
    );

    sessionStorage.setItem(
        'passwordChanged',
        'true'
    );

    logout();

    return response.data;
}

    // Sign out of the application
    function logout() {

        setAuthToken(null);
        setActiveRole(null);
        setUser(null);

    }


    return (

        <AuthContext.Provider
            value={{
    user,
    login,
    register,
    logout,
    switchRole,
    hasRole,
    updateProfile,
    changePassword
}}
        >
            {children}
        </AuthContext.Provider>

    );

}


export function useAuth() {

    return useContext(AuthContext);

}