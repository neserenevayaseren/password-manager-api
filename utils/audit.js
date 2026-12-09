
const crypto = require('crypto');
const { checkStrength } = require('./password');


const WEAK_BELOW = 3;


function auditPasswords(items) {
    const weak = [];
    const groups = new Map();       

    for (const item of items) {
        const strength = checkStrength(String(item.password || ''));
        if (strength.score < WEAK_BELOW) weak.push({ id: item.id, title: item.title, label: strength.label });


        const fingerprint = crypto.createHash('sha256').update(String(item.password || '')).digest('hex');
        if (!groups.has(fingerprint)) groups.set(fingerprint, []);
        groups.get(fingerprint).push({ id: item.id, title: item.title });
    }

    const reusedGroups = [...groups.values()].filter(g => g.length > 1);
    const reused = reusedGroups.flat();

    return {
        total: items.length,
        weak,
        reused,
        reused_groups: reusedGroups.length,
        ok: items.length > 0 && weak.length === 0 && reused.length === 0,
    };
}

module.exports = { auditPasswords, WEAK_BELOW };
