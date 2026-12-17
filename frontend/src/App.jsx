import {
    BrowserRouter,
    Routes,
    Route,
    Navigate
} from 'react-router-dom'

import { AuthProvider, useAuth } from './context/AuthContext'

import ProtectedRoute from './components/ProtectedRoute'
import MainLayout from './layouts/MainLayout'

import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/Dashboard'
import Tickets from './pages/Tickets'
import NewTicket from './pages/NewTicket'
import HelpCentre from './pages/HelpCentre'

function NewTicketAccess() {

    const { user } = useAuth()

    if (![
        'Requester',
        'Service Administrator'
    ].includes(user.role_name)) {

        return <Navigate to="/dashboard" replace />
    }

    return <NewTicket />
}

export default function App() {

    return (
        <BrowserRouter>

            <AuthProvider>

                <Routes>

                    <Route
                        path="/login"
                        element={<Login />}
                    />

                    <Route
                        path="/register"
                        element={<Register />}
                    />

                    <Route
                        element={
                            <ProtectedRoute>
                                <MainLayout />
                            </ProtectedRoute>
                        }
                    >

                        <Route
                            path="/dashboard"
                            element={<Dashboard />}
                        />

                        <Route
                            path="/tickets"
                            element={<Tickets />}
                        />

                        <Route
                            path="/tickets/new"
                            element={<NewTicketAccess />}
                        />

                        <Route
                            path="/help-centre"
                            element={<HelpCentre />}
                        />

                    </Route>

                    <Route
                        path="/"
                        element={
                            <Navigate to="/dashboard" replace />
                        }
                    />

                    <Route
                        path="*"
                        element={
                            <Navigate to="/dashboard" replace />
                        }
                    />

                </Routes>

            </AuthProvider>

        </BrowserRouter>
    )
}