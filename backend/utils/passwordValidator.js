function validatePassword(password) {

    const errors = [];

    if (typeof password !== 'string') {
        return ['Password is required'];
    }

    if (password.length < 6) {
        errors.push(
            'Password must contain at least 6 characters'
        );
    }

    if (!/[A-Z]/.test(password)) {
        errors.push(
            'Password must contain an uppercase letter'
        );
    }

    if (!/[a-z]/.test(password)) {
        errors.push(
            'Password must contain a lowercase letter'
        );
    }

    if (!/[0-9]/.test(password)) {
        errors.push(
            'Password must contain a number'
        );
    }

    if (!/[^A-Za-z0-9\s]/.test(password)) {
        errors.push(
            'Password must contain a special character'
        );
    }

    if (Buffer.byteLength(password, 'utf8') > 72) {
    errors.push('Password is too long');
}


    return errors;

}

module.exports = {
    validatePassword
};