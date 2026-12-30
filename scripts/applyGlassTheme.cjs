/* Applies the Stage 32.5 CSS layer without replacing existing rules. */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const root = path.resolve(__dirname, '..');
const globals = path.join(root, 'frontend', 'src', 'app', 'globals.css');
const theme = path.join(root, 'frontend', 'src', 'app', 'glass-theme.css');
const start = '/* SERVICE-DESK GLASS THEME START */';
const end = '/* SERVICE-DESK GLASS THEME END */';

function stripLayer(source) {
    const a = source.indexOf(start);
    const b = source.indexOf(end);
    if (a === -1 && b === -1) return source;
    if (a === -1 || b === -1 || b < a ||
        source.indexOf(start, a + start.length) !== -1 ||
        source.indexOf(end, b + end.length) !== -1 ||
        a < 2 || source.slice(a - 2, a) !== '\n\n' ||
        source.slice(b + end.length, b + end.length + 1) !== '\n') {
        throw new Error('Unexpected theme markers. globals.css left unchanged.');
    }
    return source.slice(0, a - 2) + source.slice(b + end.length + 1);
}
try {
    const args = process.argv.slice(2);
    if (args.length > 1 || (args.length && args[0] !== '--remove')) {
        throw new Error('Usage: node scripts/applyGlassTheme.cjs [--remove]');
    }
    const remove = args[0] === '--remove';
    const source = fs.readFileSync(globals, 'utf8');
    const original = stripLayer(source);
    let next = original;
    if (!remove) {
        const layer = fs.readFileSync(theme, 'utf8').trim();
        if (!layer || layer.includes(start) || layer.includes(end)) throw new Error('Invalid theme file.');
        next += '\n\n' + start + '\n' + layer + '\n' + end + '\n';
    }
    if (next === source) {
        console.log(remove ? 'Theme is already removed.' : 'Glass theme already applied.');
    } else {
        const backupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ServiceDesk-glass-'));
        const backup = path.join(backupDir, 'globals.css');
        fs.copyFileSync(globals, backup);
        const temp = globals + '.glass-' + process.pid + '.tmp';
        try {
            fs.writeFileSync(temp, next, { flag: 'wx' });
            fs.renameSync(temp, globals);
        } finally {
            if (fs.existsSync(temp)) fs.unlinkSync(temp);
        }
        console.log('Backup: ' + backup);
        console.log(remove ? 'Glass theme removed.' : 'Glass theme applied.');
        console.log('Updated: ' + globals);
    }
} catch (error) {
    console.error('Theme installation failed: ' + error.message);
    process.exitCode = 1;
}
