import PasswordRecovery from '../../screens/PasswordRecovery';

export const metadata = {
    title: 'Reset password | Service Desk',
    robots: { index: false, follow: false },
    referrer: 'no-referrer'
};

export default function ResetPasswordPage() {
    return <PasswordRecovery mode="reset" />;
}
