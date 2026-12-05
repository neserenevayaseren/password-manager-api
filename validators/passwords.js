const Joi = require('joi');
const { id, listBase } = require('./common');

// Секретные поля через API недоступны: пароль и заметки видны и редактируются только на сайте
const secret = name => Joi.any().forbidden().messages({
    'any.unknown': `Поле «${name}» недоступно через API: секретные данные доступны только в веб-интерфейсе`,
});

const f = {
    title:       Joi.string().trim().min(1).max(100),
    username:    Joi.string().trim().min(1).max(100),
    url:         Joi.string().uri({ scheme: ['http', 'https'] }).max(255).allow(null),
    category_id: Joi.number().integer().positive().allow(null),
    user_id:     Joi.number().integer().positive(),
    password:    secret('password'),
    notes:       secret('notes'),
};

module.exports = {
    id,
    // user_id обязателен: пароль, который генерирует сервер, шифруется ключом владельца
    create:  Joi.object({
        ...f,
        title: f.title.required(),
        username: f.username.required(),
        user_id: f.user_id.required(),
    }),
    replace: Joi.object({ ...f, title: f.title.required(), username: f.username.required() }),
    patch: Joi.object(f).min(1),
    list: Joi.object({
        ...listBase,
        sort: Joi.string().valid('id', 'title', 'username', 'created_at').default('id'),
        category_id: Joi.number().integer().positive(),
        user_id: Joi.number().integer().positive(),
    }),
    generate: Joi.object({
        length: Joi.number().integer().min(8).max(128).default(16),
        lowercase: Joi.boolean().default(true),
        uppercase: Joi.boolean().default(true),
        digits: Joi.boolean().default(true),
        symbols: Joi.boolean().default(true),
        excludeAmbiguous: Joi.boolean().default(false),
    }),
    checkStrength: Joi.object({ password: Joi.string().min(1).max(128).required() }),
};