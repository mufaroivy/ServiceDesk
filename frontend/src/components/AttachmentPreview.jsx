'use client';

import { useEffect, useId, useRef, useState } from 'react';

export function getPreviewType(file) {
    const type = (file.file_type || file.type || '').toLowerCase();
    if (['image/png', 'image/jpeg', 'application/pdf'].includes(type)) return type;
    if (type && type !== 'application/octet-stream') return '';
    const name = file.file_name || file.name || '';
    if (/\.png$/i.test(name)) return 'image/png';
    if (/\.jpe?g$/i.test(name)) return 'image/jpeg';
    if (/\.pdf$/i.test(name)) return 'application/pdf';
    return '';
}

export default function AttachmentPreview({ file, name, type, onClose }) {
    const dialog = useRef(null);
    const titleId = useId();
    const [url, setUrl] = useState('');
    const [error, setError] = useState('');
    const supported = ['image/png', 'image/jpeg', 'application/pdf'].includes(type);

    useEffect(() => {
        if (!supported) return;
        const objectUrl = URL.createObjectURL(new Blob([file], { type }));
        setUrl(objectUrl);
        setError('');
        return () => URL.revokeObjectURL(objectUrl);
    }, [file, type, supported]);

    useEffect(() => {
        const element = dialog.current;
        if (!element) return;
        if (!element.open) element.showModal();
        return () => { if (element.open) element.close(); };
    }, []);

    function dismiss() {
        if (dialog.current?.open) dialog.current.close();
        onClose();
    }

    return (
        <dialog ref={dialog} aria-labelledby={titleId}
            className="border rounded shadow p-3"
            style={{
                position: 'fixed', inset: 0, margin: 'auto',
                width: 'min(94vw, 1000px)', maxHeight: '94vh',
                overflow: 'auto', background: '#fff', color: '#172033'
            }}
            onCancel={event => { event.preventDefault(); dismiss(); }}>
            <div className="d-flex align-items-center justify-content-between gap-3 mb-3">
                <h5 id={titleId} className="m-0" style={{ overflowWrap: 'anywhere' }}>
                    {name}
                </h5>
                <button type="button" onClick={dismiss} className="btn btn-outline-secondary">
                    Close
                </button>
            </div>
            {!supported ? (
                <p role="alert">This file type cannot be previewed.</p>
            ) : !url ? (
                <p role="status">Preparing preview...</p>
            ) : type === 'application/pdf' ? (
                <>
                    <iframe src={url} title={'PDF preview: ' + name}
                        className="w-100 border rounded" style={{ height: '72vh' }} />
                    <p className="small text-secondary mt-2 mb-0">
                        If your browser does not display the PDF,{' '}
                        <a href={url} target="_blank" rel="noopener noreferrer">open it in a new tab</a>.
                    </p>
                </>
            ) : (
                <>
                    <img src={url} alt={name} className="d-block mx-auto img-fluid"
                        style={{ maxHeight: '74vh', objectFit: 'contain' }}
                        onError={() => setError('Unable to display this picture. The image may be invalid or damaged.')} />
                    {error && <p role="alert" className="text-danger mt-2">{error}</p>}
                </>
            )}
        </dialog>
    );
}
