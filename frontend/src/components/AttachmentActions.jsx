'use client';

import { useEffect, useRef, useState } from 'react';
import api from '../api/api';
import { formatSize, isImage } from './AttachmentPicker';
import AttachmentPreview, { getPreviewType } from './AttachmentPreview';

export default function AttachmentActions({ ticketId, attachment }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [preview, setPreview] = useState(null);
    const controllerRef = useRef(null);
    const previewType = getPreviewType(attachment);

    useEffect(() => () => controllerRef.current?.abort(), []);

    async function fetchFile(asPreview) {
        if (busy) return;
        setBusy(true);
        setError('');
        const controller = new AbortController();
        controllerRef.current = controller;
        try {
            const response = await api.get(
                '/tickets/' + ticketId + '/attachments/' + attachment.attachment_id + '/download',
                { responseType: 'blob', signal: controller.signal }
            );
            if (controller.signal.aborted) return;
            if (asPreview) {
                if (!previewType) throw new Error('Unsupported preview type.');
                setPreview(response.data);
            } else {
                const url = URL.createObjectURL(response.data);
                const link = document.createElement('a');
                link.href = url;
                link.download = attachment.file_name;
                document.body.appendChild(link);
                link.click();
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 30000);
            }
        } catch (err) {
            if (controller.signal.aborted) return;
            let message = 'Unable to retrieve attachment.';
            if (err.response?.data instanceof Blob) {
                try { message = JSON.parse(await err.response.data.text()).message || message; } catch {}
            }
            setError(message);
        } finally {
            if (!controller.signal.aborted) setBusy(false);
        }
    }

    return <div className="border rounded p-2 my-2">
        <div className="d-flex flex-wrap align-items-center gap-2">
            <i className={'bi ' + (isImage(attachment) ? 'bi-image' : 'bi-file-earmark')} />
            <div className="flex-grow-1" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <div className="fw-semibold">{attachment.file_name}</div>
                <small className="text-secondary">
                    {formatSize(attachment.file_size)} · <span className="text-success">Sent</span>
                    {attachment.is_internal ? ' · Internal' : ''}
                    {attachment.uploaded_at && ' · ' + new Date(attachment.uploaded_at).toLocaleString('en-GB', { timeZone: 'Africa/Harare' })}
                </small>
            </div>
            {previewType && <button type="button"
                className="btn btn-sm btn-outline-primary" disabled={busy} onClick={() => fetchFile(true)}>
                <i className="bi bi-eye me-1" />Preview
            </button>}
            <button type="button" className="btn btn-sm btn-outline-primary" disabled={busy}
                onClick={() => fetchFile(false)}>
                <i className="bi bi-download me-1" />Download
            </button>
        </div>
        {busy && <small role="status">Retrieving attachment…</small>}
        {error && <div className="text-danger small mt-2" role="alert">{error}</div>}
        {preview && (
            <AttachmentPreview file={preview} name={attachment.file_name}
                type={previewType} onClose={() => setPreview(null)} />
        )}
    </div>;
}
