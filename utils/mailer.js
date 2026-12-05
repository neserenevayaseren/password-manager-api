// Отправка писем (код для сброса пароля).
// Если задан SMTP_HOST, письмо уходит через SMTP (пакет nodemailer, нужен npm install).
// Без SMTP письмо только выводится в консоль сервера: так удобно проверять в разработке,
// но на почту оно в этом случае НЕ приходит.
//
// Настройки (удобно хранить в файле .env, пример в .env.example):
//   SMTP_HOST, SMTP_PORT (587), SMTP_SECURE (true для порта 465), SMTP_USER, SMTP_PASS, SMTP_FROM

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
        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 20000,
    });
    return transport;
}

async function sendMail({ to, subject, text, html }) {
    if (!isConfigured()) {
        console.log(`\n✉️  [письмо НЕ отправлено: SMTP не настроен, оно показано только здесь]\n` +
            `   Кому: ${to}\n   Тема: ${subject}\n${text.split('\n').map(l => '   ' + l).join('\n')}\n`);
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

module.exports = { sendMail, isConfigured };
