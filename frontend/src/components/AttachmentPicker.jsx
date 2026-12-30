'use client';

import { useEffect, useId, useRef, useState } from 'react';
import AttachmentPreview, { getPreviewType } from './AttachmentPreview';

export function isImage(file) {
    return ['image/png', 'image/jpeg'].includes(getPreviewType(file));
}

export function formatSize(value) {
    const size = Number(value || 0);
    return size >= 1024 * 1024
        ? (size / (1024 * 1024)).toFixed(2) + ' MB'
        : (size / 1024).toFixed(1) + ' KB';
}

function DraftImage({ file }) {
    const [url, setUrl] = useState('');
    useEffect(() => {
        const objectUrl = URL.createObjectURL(new Blob([file], { type: getPreviewType(file) }));
        setUrl(objectUrl);
        return () => URL.revokeObjectURL(objectUrl);
    }, [file]);
    return url ? <img src={url} alt={'Preview of ' + file.name}
        className="rounded border" style={{ width: 100, height: 80, objectFit: 'contain' }} /> : null;
}

export default function AttachmentPicker({ files, setFiles, disabled = false }) {
    const inputId = useId();
    const [error, setError] = useState('');
    const [dragging, setDragging] = useState(false);
    const [previewFile, setPreviewFile] = useState(null);
    const ref = useRef(null);

    function choose(incoming) {
        if (disabled || !incoming.length) return;
        const additions = Array.from(incoming);
        const next = [...files];
        for (const file of additions) {
            if (!/\.(png|jpe?g|pdf)$/i.test(file.name) ||
                (file.type && !['image/png','image/jpeg','application/pdf','application/octet-stream'].includes(file.type))) {
                setError('Choose PNG, JPG, JPEG or PDF files only.');
                return;
            }
            if (!file.size || file.size > 5 * 1024 * 1024) {
                setError('Each file must be non-empty and no larger than 5 MB.');
                return;
            }
            if (!next.some(item => item.name === file.name && item.size === file.size &&
                item.lastModified === file.lastModified)) next.push(file);
        }
        if (next.length > 3 || next.reduce((total, file) => total + file.size, 0) > 8 * 1024 * 1024) {
            setError('Select up to 3 files, with a maximum combined size of 8 MB.');
            return;
        }
        setFiles(next);
        setError('');
        requestAnimationFrame(() => ref.current?.scrollIntoView({ block: 'nearest',
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    }

    return <div className="my-3" ref={ref}>
        <label htmlFor={inputId} className="form-label fw-semibold">
            <i className="bi bi-paperclip me-2" />Attachments (optional)
        </label>
        <div className={'rounded border p-3 ' + (dragging ? 'bg-primary-subtle' : 'bg-light')}
            tabIndex={disabled ? -1 : 0}
            aria-label="Attachment drop area; paste a screenshot here"
            onDragOver={event => { event.preventDefault(); if (!disabled) setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={event => {
                event.preventDefault(); setDragging(false);
                choose(event.dataTransfer.files);
            }}
            onPaste={event => {
                const images = Array.from(event.clipboardData.files).filter(file =>
                    ['image/png','image/jpeg'].includes(file.type));
                if (images.length && !disabled) { event.preventDefault(); choose(images); }
            }}>
            <input id={inputId} type="file" multiple accept=".png,.jpg,.jpeg,.pdf"
                disabled={disabled} className="form-control"
                onChange={event => { choose(event.target.files); event.target.value = ''; }} />
            <small className="text-secondary d-block mt-2">
                Choose files, drag and drop, or click here and paste a screenshot.
                PNG, JPEG or PDF. Up to 3 files, 5 MB each and 8 MB combined.
                Do not include passwords or confidential credentials.
            </small>
        </div>
        {error && <div className="alert alert-danger mt-2" role="alert">{error}</div>}
        {files.length > 0 && <div className="mt-3">
            {files.map((file, index) => <div key={file.name + '-' + file.lastModified + '-' + index}
                className="d-flex align-items-center flex-wrap gap-3 border rounded p-2 mb-2">
                {isImage(file) ? <DraftImage file={file} /> : <i className="bi bi-file-earmark-pdf fs-3" />}
                <div className="flex-grow-1" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    <div className="fw-semibold">{file.name}</div>
                    <small className="text-secondary">{formatSize(file.size)} · Ready to send · Not sent</small>
                </div>
                {getPreviewType(file) && (
                    <button type="button" className="btn btn-sm btn-outline-primary"
                        disabled={disabled} onClick={() => setPreviewFile(file)}>
                        <i className="bi bi-eye me-1" />Preview
                    </button>
                )}
                <button type="button" className="btn btn-sm btn-outline-danger" disabled={disabled}
                    onClick={() => { setFiles(files.filter((_, i) => i !== index)); setError(''); }}>
                    <i className="bi bi-x-lg me-1" />Remove
                </button>
            </div>)}
            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={disabled}
                onClick={() => { setFiles([]); setError(''); }}>Remove all</button>
        </div>}
        <small className="text-secondary d-block mt-2">Files are not sent until you submit or send the message.</small>
        {previewFile && files.includes(previewFile) && (
            <AttachmentPreview file={previewFile} name={previewFile.name}
                type={getPreviewType(previewFile)} onClose={() => setPreviewFile(null)} />
        )}
    </div>;
}
