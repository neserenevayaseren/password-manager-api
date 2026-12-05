const Joi = require('joi');
const { id, listBase } = require('./common');

// Те же правила, что и в форме регистрации на сайте:
// логин 5–20 символов и пароль 8–20 символов, без пробелов
const noSpaces = { 'string.pattern.base': '{{#label}} must not contain spaces' };

const f = {
    username: Joi.string().pattern(/^\S+$/).min(5).max(20).messages(noSpaces),
    master_password: Joi.string().pattern(/^\S+$/).min(8).max(20).messages(noSpaces),
    // e-mail нужен для восстановления пароля по ссылке из письма
    email: Joi.string().trim().lowercase().email({ tlds: { allow: false } }).max(255).allow(null),
};

module.exports = {
    id,
    create: Joi.object({
        username: f.username.required(),
        master_password: f.master_password.required(),
        email: f.email,
    }),
    replace: Joi.object({
        username: f.username.required(),
        master_password: f.master_password.required(),
        email: f.email,
    }),
    patch: Joi.object(f).min(1),
    list: Joi.object({
        ...listBase,
        sort: Joi.string().valid('id', 'username', 'created_at').default('id'),
    }),
};
