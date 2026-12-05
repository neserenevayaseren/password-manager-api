const model = require('../models/passwordModel');
const categoryModel = require('../models/categoryModel');
const userModel = require('../models/userModel');
const ApiError = require('../utils/ApiError');
const events = require('../events');
const { meta } = require('../utils/pagination');
const { generatePassword, generatePasswordAdvanced, checkStrength } = require('../utils/password');

const notFound = id => ApiError.notFound(`Пароль с id=${id} не найден`);

// Изменения через API сразу видны в открытых вкладках сайта владельца записи
const notify = (...items) => items.forEach(it => it && events.notifyUser(it.user_id, { type: 'item', id: it.id }));

// Категория должна существовать и принадлежать тому же пользователю, что и запись
async function assertCategoryOwner(categoryId, userId) {
    if (categoryId == null) return;
    const category = await categoryModel.getById(categoryId);
    if (!category) {
        throw new ApiError(400, 'INVALID_REFERENCE', 'Указанная категория не существует');
    }
    if (userId == null || category.user_id !== userId) {
        throw new ApiError(400, 'INVALID_REFERENCE',
            'Категория принадлежит другому пользователю (или у записи не указан user_id)');
    }
}

async function assertUserExists(userId) {
    if (!(await userModel.getById(userId))) {
        throw new ApiError(400, 'INVALID_REFERENCE', 'Указанный пользователь не существует');
    }
}

// Владельца записи менять нельзя: секретные поля зашифрованы ключом владельца
function assertSameOwner(before, body) {
    if (body.user_id !== undefined && body.user_id !== before.user_id) {
        throw new ApiError(400, 'INVALID_REFERENCE', 'Владельца записи менять нельзя');
    }
}

function buildPassword(opts) {
    if (!(opts.lowercase || opts.uppercase || opts.digits || opts.symbols)) {
        throw ApiError.badRequest('Включите хотя бы один набор символов (lowercase, uppercase, digits, symbols)');
    }
    return generatePasswordAdvanced(opts);
}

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
    const data = { ...req.valid.body };
    // пароль через API не передаётся: сервер генерирует его и сохраняет зашифрованным,
    // владелец увидит его на сайте
    data.password = generatePassword();
    await assertUserExists(data.user_id);
    await assertCategoryOwner(data.category_id, data.user_id);
    const item = await model.create(data);
    notify(item);
    res.status(201).location(`/api/v1/passwords/${item.id}`).json({ data: item });
};

// PUT: полная замена; необязательные поля, которые не пришли, становятся null.
// Пароль и заметки не меняются (они недоступны через API), владелец тоже.
exports.replace = async (req, res) => {
    const { id } = req.valid.params;
    const b = req.valid.body;
    const before = await model.getById(id);
    if (!before) throw notFound(id);
    assertSameOwner(before, b);
    await assertCategoryOwner(b.category_id ?? null, before.user_id);
    const item = await model.update(id, {
        title: b.title,
        username: b.username,
        url: b.url ?? null,
        category_id: b.category_id ?? null,
    });
    if (!item) throw notFound(id);
    notify(before, item);
    res.json({ data: item });
};

// PATCH: меняются только присланные поля
exports.patch = async (req, res) => {
    const { id } = req.valid.params;
    const b = req.valid.body;
    const before = await model.getById(id);
    if (!before) throw notFound(id);
    assertSameOwner(before, b);
    if ('category_id' in b) await assertCategoryOwner(b.category_id, before.user_id);
    const { user_id, ...fields } = b;
    const item = await model.update(id, fields);
    if (!item) throw notFound(id);
    notify(before, item);
    res.json({ data: item });
};

exports.remove = async (req, res) => {
    const { id } = req.valid.params;
    const before = await model.getById(id);
    if (!(await model.remove(id))) throw notFound(id);
    notify(before);
    res.status(204).end();
};

exports.generate = async (req, res) => {
    const password = buildPassword(req.valid.body);
    res.json({ data: { password, length: password.length, strength: checkStrength(password) } });
};

exports.checkStrength = async (req, res) => {
    res.json({ data: checkStrength(req.valid.body.password) });
};

exports.regenerate = async (req, res) => {
    const { id } = req.valid.params;
    const item = await model.update(id, { password: buildPassword(req.valid.body) });
    if (!item) throw notFound(id);
    notify(item);
    res.json({ data: item });
};
