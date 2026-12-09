
const fs = require('fs');
const path = require('path');

function loadEnv(file = path.join(__dirname, '..', '.env')) {
    let text;
    try {
        text = fs.readFileSync(file, 'utf8');
    } catch (err) {
        return false;             // файла нет – ничего страшного
    }
    for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eq = line.indexOf('=');
        if (eq < 1) continue;
        const key = line.slice(0, eq).trim();
        let value = line.slice(eq + 1).trim();
        if (/^(".*"|'.*')$/.test(value)) value = value.slice(1, -1);
        if (process.env[key] === undefined) process.env[key] = value;
    }
    return true;
}

loadEnv();

module.exports = { loadEnv };
