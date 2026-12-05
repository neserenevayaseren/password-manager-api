const model = require('../models/categoryModel');
const passwordModel = require('../models/passwordModel');
const ApiError = require('../utils/ApiError');
const events = require('../events');
const { meta } = require('../utils/pagination');

const notFound = id => ApiError.notFound(`Категория с id=${id} не найдена`);

// Категории принадлежат пользователю – обновляем его открытые вкладки на сайте
const notify = (category) => category && events.notifyUser(category.user_id, { type: 'category' });

exports.list = async (req, res) => {
    const q = req.valid.query;
    const { rows, total } = await model.list(q);
    res.json({ data: rows, meta: meta(q, total) });
};

exports.getOne = async (req, res) => {
    const { id } = req.valid.params;
    const item = await model.getById(id);
    if (!item) throw notFound(id);
    res.json({ data: item });
};

exports.create = async (req, res) => {
    const item = await model.create(req.valid.body);
    notify(item);
    res.status(201).location(`/api/v1/categories/${item.id}`).json({ data: item });
};

exports.replace = async (req, res) => {
    const { id } = req.valid.params;
    const b = req.valid.body;
    const item = await model.update(id, { name: b.name, description: b.description ?? null });
    if (!item) throw notFound(id);
    notify(item);
    res.json({ data: item });
};

exports.patch = async (req, res) => {
    const { id } = req.valid.params;
    const item = await model.update(id, req.valid.body);
    if (!item) throw notFound(id);
    notify(item);
    res.json({ data: item });
};

exports.remove = async (req, res) => {
    const { id } = req.valid.params;
    const before = await model.getById(id);
    if (!(await model.remove(id))) throw notFound(id);   // если есть пароли – 409 даст обработчик ошибок
    notify(before);
    res.status(204).end();
};

// вложенный ресурс: GET /categories/:id/passwords
exports.passwords = async (req, res) => {
    const { id } = req.valid.params;
    if (!(await model.getById(id))) throw notFound(id);
    const q = req.valid.query;
    const { rows, total } = await passwordModel.list({ ...q, category_id: id });
    res.json({ data: rows, meta: meta(q, total) });
};
