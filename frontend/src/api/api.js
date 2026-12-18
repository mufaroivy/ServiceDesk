import axios from 'axios';

const api = axios.create({
    baseURL: '/api',
    timeout: 15000,

    headers: {
        'Content-Type': 'application/json'
    }
});


// Configure the authentication token
export function setAuthToken(token) {

    if (token) {

        api.defaults.headers.common.Authorization =
            `Bearer ${token}`;

    } else {

        delete api.defaults.headers.common.Authorization;

    }

}


// Configure the currently selected role
export function setActiveRole(role) {

    if (role) {

        api.defaults.headers.common['X-Active-Role'] =
            role;

    } else {

        delete api.defaults.headers.common['X-Active-Role'];

    }

}


export default api;