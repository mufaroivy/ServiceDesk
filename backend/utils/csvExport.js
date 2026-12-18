function escapeCsvValue(value) {
    if (value === null || value === undefined) {
        return '""';
    }

    let text;

    if (value instanceof Date) {
        text = value.toISOString();
    } else if (typeof value === 'object') {
        text = JSON.stringify(value);
    } else {
        text = String(value);
    }

    // Prevent spreadsheet formula injection
    if (/^[\s\uFEFF]*[=+\-@]/.test(text) ||
        /^[\t\r\n]/.test(text)) {
        text = "'" + text;
    }

    return `"${text.replace(/"/g, '""')}"`;
}

function sendCsv(res, filename, columns, rows) {
    const headers = columns
        .map(column => escapeCsvValue(column.label))
        .join(',');

    const records = rows.map(row =>
        columns
            .map(column => escapeCsvValue(row[column.key]))
            .join(',')
    );

    const csv = '\uFEFF' + [headers, ...records].join('\r\n');

    res.setHeader(
        'Content-Type',
        'text/csv; charset=utf-8'
    );

    res.setHeader(
        'Content-Disposition',
        `attachment; filename="${filename}"`
    );

    res.setHeader('Cache-Control', 'no-store');

    return res.send(csv);
}

module.exports = { sendCsv };