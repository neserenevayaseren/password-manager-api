
let transport = null;

function isConfigured() {
    return !!process.env.SMTP_HOST;
}

function getTransport() {
    if (transport) return transport;
    let nodemailer;
    try {
        nodemailer = require('nodemailer');
    } catch (err) {
        throw new Error('Задан SMTP_HOST, но пакет nodemailer не установлен: выполните npm install');
    }
    const port = Number(process.env.SMTP_PORT) || 587;
    transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
    });
    return transport;
}

async function sendMail({ to, subject, text, html }) {
    if (!isConfigured()) {
        printToConsole({ to, subject, text }, 'SMTP не настроен');
        return;
    }
    await getTransport().sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER || 'Менеджер паролей <no-reply@localhost>',
        to,
        subject,
        text,
        html,
    });
    console.log(`✉️  Письмо отправлено на ${to}`);
}


function printToConsole({ to, subject, text }, reason) {
    console.log(`\n✉️  [письмо НЕ отправлено: ${reason}, оно показано только здесь]\n` +
        `   Кому: ${to}\n   Тема: ${subject}\n${text.split('\n').map(l => '   ' + l).join('\n')}\n`);
}

module.exports = { sendMail, isConfigured, printToConsole };
