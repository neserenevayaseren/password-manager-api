// Общие правила для логина, пароля и e-mail (регистрация, профиль, сброс пароля)
const USERNAME_MIN = 5;
const USERNAME_MAX = 20;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 20;
const EMAIL_MAX = 255;

function validateUsername(username) {
    if (username.length === 0) return ['Логин не может быть пустым'];
    if (/\s/.test(username)) return ['Логин не должен содержать пробелы'];
    if (username.length < USERNAME_MIN || username.length > USERNAME_MAX) {
        return [`Логин должен быть от ${USERNAME_MIN} до ${USERNAME_MAX} символов`];
    }
    return [];
}

function validatePassword(password, label = 'Пароль') {
    if (password.length === 0) return [`${label} не может быть пустым`];
    if (/\s/.test(password)) return [`${label} не должен содержать пробелы`];
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
        return [`${label} должен быть от ${PASSWORD_MIN} до ${PASSWORD_MAX} символов`];
    }
    return [];
}

// Возвращает { errors, email } (email в нижнем регистре)
function validateEmail(raw) {
    const email = String(raw || '').trim().toLowerCase();
    if (email.length === 0) return { errors: ['E-mail не может быть пустым'], email };
    if (email.length > EMAIL_MAX || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        return { errors: ['Введите корректный e-mail'], email };
    }
    return { errors: [], email };
}

module.exports = { validateUsername, validatePassword, validateEmail, PASSWORD_MIN, PASSWORD_MAX };
