const multer = require('multer');
const path = require('path');
const { randomUUID } = require('crypto');
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_TOTAL_SIZE = 8 * 1024 * 1024;
const MAX_FILES = 3;
const MAX_ATTACHMENTS = 10;

function httpError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

const parseFiles = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES,
        fields: 4, fieldSize: 64 * 1024, parts: 8 }
}).array('files', MAX_FILES);

// Non-multipart JSON remains supported.
function batchUploadMiddleware(req, res, next) {
    if (!req.is('multipart/form-data')) {
        req.files = [];
        return next();
    }
    parseFiles(req, res, error => {
        if (error) return res.status(400).json({
            success: false,
            message: 'Choose up to 3 PNG, JPEG or PDF files, maximum 5 MB each and 8 MB combined.'
        });
        return next();
    });
}

function validateFile(file) {

    if (
        !file ||
        !file.buffer ||
        file.size === 0 ||
        file.size > MAX_FILE_SIZE
    ) {
        throw httpError(
            400,
            'Please select a file smaller than or equal to 5 MB'
        );
    }

    const originalName = path.win32.basename(
        path.posix.basename(file.originalname)
    );

    const extension =
        path.extname(originalName).toLowerCase();

    const buffer = file.buffer;

    let fileType = null;


    // PNG signature

    if (
        extension === '.png' &&
        buffer.length >= 8 &&
        buffer.subarray(0, 8).equals(
            Buffer.from(
                '89504e470d0a1a0a',
                'hex'
            )
        )
    ) {
        fileType = 'image/png';
    }


    // JPEG signature

    if (
        ['.jpg', '.jpeg'].includes(extension) &&
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
    ) {
        fileType = 'image/jpeg';
    }


    // PDF signature

    if (
        extension === '.pdf' &&
        buffer.subarray(0, 5).toString() === '%PDF-'
    ) {
        fileType = 'application/pdf';
    }

    if (!fileType) {
        throw httpError(
            400,
            'Only valid PNG, JPEG and PDF files are accepted'
        );
    }

    const cleanBase =
        path.basename(
            originalName,
            path.extname(originalName)
        )
            .replace(/[^a-zA-Z0-9_ ().-]/g, '_')
            .slice(0, 180) || 'attachment';

    return {
        filename: cleanBase + extension,
        fileType
    };
}



function validateBatch(files = []) {
    if (!Array.isArray(files) || files.length > MAX_FILES ||
        files.reduce((sum, file) => sum + file.size, 0) > MAX_TOTAL_SIZE) {
        throw httpError(400, 'Choose up to 3 files, maximum 8 MB combined.');
    }
    return files.map(file => ({ file, ...validateFile(file) }));
}

// Call within the same transaction as ticket/message creation.
// Existing ticket mutations must hold the ticket row lock.
async function saveAttachments(client, ticketId, userId, files, isInternal = false, commentId = null) {
    if (!files.length) return [];
    const count = await client.query(`
        SELECT COUNT(*)::INTEGER AS total FROM public.attachments
        WHERE ticket_id = $1 AND is_internal = $2
    `, [ticketId, isInternal]);
    if (Number(count.rows[0].total) + files.length > MAX_ATTACHMENTS) {
        throw httpError(400, 'This ticket has reached the attachment limit (10 per visibility type). Remove files from this draft.');
    }
    const saved = [];
    for (const item of files) {
        const result = await client.query(`
            INSERT INTO public.attachments (
                ticket_id, uploaded_by, file_name, file_path, file_type,
                file_size, file_data, is_internal, comment_id
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
            RETURNING attachment_id, file_name, file_type, file_size,
                is_internal, uploaded_at, comment_id
        `, [ticketId, userId, item.filename, 'database:' + randomUUID(),
            item.fileType, item.file.size, item.file.buffer, isInternal, commentId]);
        saved.push(result.rows[0]);
        await client.query(`
            INSERT INTO public.audit_logs(user_id, action, entity_type, entity_id)
            VALUES ($1,$2,'ticket',$3)
        `, [userId, isInternal ? 'UPLOAD_INTERNAL_ATTACHMENT' : 'UPLOAD_TICKET_ATTACHMENT', ticketId]);
    }
    return saved;
}

module.exports = { batchUploadMiddleware, validateBatch, saveAttachments, validateFile };
