

const bcrypt = require('bcrypt');
const crypto = require('crypto');

const ROUNDS = 10;
const CURRENT_SCHEME = 2;

function normalizeLogin(login) {
    return String(login).trim().toLowerCase();
}


function secret(login, password) {
    return crypto.createHash('sha256')
        .update(normalizeLogin(login), 'utf8')
        .update('\u0000')
        .update(String(password), 'utf8')
        .digest('base64');
}

async function hashPassword(login, password) {
    return bcrypt.hash(secret(login, password), ROUNDS);
}


const DUMMY_HASH = bcrypt.hashSync(secret('dummy', 'dummy-password-for-timing'), ROUNDS);

async function verifyPassword(login, password, hash, scheme = CURRENT_SCHEME) {
    if (!hash) {
        await bcrypt.compare(secret(login, password), DUMMY_HASH);      
        return false;
    }
    if (scheme === 1) return bcrypt.compare(String(password), hash);
    return bcrypt.compare(secret(login, password), hash);
}

module.exports = { hashPassword, verifyPassword, normalizeLogin, CURRENT_SCHEME };
