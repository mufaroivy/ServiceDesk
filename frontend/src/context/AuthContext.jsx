/* eslint-disable react-refresh/only-export-components */

import {
    createContext,
    useContext,
    useState
} from 'react'

import api, { setAuthToken } from '../api/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {

    const [user, setUser] = useState(null)

    async function login(email, password) {

        const response = await api.post('/auth/login', {
            email,
            password
        })

        const { token, user } = response.data

        setAuthToken(token)

        setUser(user)

        return user
    }

    async function register(userData) {

        const response = await api.post(
            '/auth/register',
            userData
        )

        return response.data
    }

    function logout() {
        setAuthToken(null)
        setUser(null)
    }

    return (
        <AuthContext.Provider
            value={{
                user,
                login,
                register,
                logout
            }}
        >
            {children}
        </AuthContext.Provider>
    )
}

export function useAuth() {
    return useContext(AuthContext)
}
