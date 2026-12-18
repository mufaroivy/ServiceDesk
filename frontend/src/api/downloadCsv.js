import api from './api';

export async function downloadCsv(
    endpoint,
    filename,
    params = {}
) {
    try {
        const response = await api.get(endpoint, {
            params,
            responseType: 'blob'
        });

        const blob = new Blob(
            [response.data],
            { type: 'text/csv;charset=utf-8;' }
        );

        const url = window.URL.createObjectURL(blob);

        const link = document.createElement('a');

        link.href = url;
        link.download = filename;

        document.body.appendChild(link);

        link.click();
        link.remove();

        setTimeout(() => {
            window.URL.revokeObjectURL(url);
        }, 1000);

    } catch (error) {
        const data = error.response?.data;

        if (data instanceof Blob) {
            let message;

            try {
                const parsed = JSON.parse(await data.text());
                message = parsed.message;
            } catch {
                // The server did not return JSON.
            }

            throw new Error(
                message || 'Unable to download report'
            );
        }

        throw new Error(
            data?.message ||
            error.message ||
            'Unable to download report'
        );
    }
}