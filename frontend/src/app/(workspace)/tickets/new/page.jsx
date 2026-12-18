import NewTicket from '../../../../screens/NewTicket';
import ProtectedRoute from '../../../../components/ProtectedRoute';

export default function NewTicketPage() {

    return (
        <ProtectedRoute
            allowedRoles={[
                'Requester',
                'Service Administrator'
            ]}
        >
            <NewTicket />
        </ProtectedRoute>
    );
}