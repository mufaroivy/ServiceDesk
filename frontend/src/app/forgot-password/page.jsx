import PasswordRecovery from '../../screens/PasswordRecovery';

export const metadata = {
    title: 'Forgot password | Service Desk',
    robots: { index: false, follow: false },
    referrer: 'no-referrer'
};

export default function ForgotPasswordPage() {
    return <PasswordRecovery mode="forgot" />;
}
