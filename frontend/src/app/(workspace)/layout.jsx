import ProtectedRoute from '../../components/ProtectedRoute';
import MainLayout from '../../layouts/MainLayout';

export default function WorkspaceLayout({ children }) {

    return (
        <ProtectedRoute>

            <MainLayout>
                {children}
            </MainLayout>

        </ProtectedRoute>
    );
}