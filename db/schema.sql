CREATE TABLE IF NOT EXISTS password_items (
  id SERIAL PRIMARY KEY,
  title VARCHAR(100) NOT NULL,
  username VARCHAR(100) NOT NULL,
  password VARCHAR(128) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS request_logs (
  id SERIAL PRIMARY KEY,
  method VARCHAR(10),
  url TEXT,
  event_type VARCHAR(50),
  details TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(255) UNIQUE,
  master_password_hash VARCHAR(100) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  description VARCHAR(255),
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE password_items
  ADD COLUMN IF NOT EXISTS url VARCHAR(255),
  ADD COLUMN IF NOT EXISTS notes VARCHAR(1000),
  ADD COLUMN IF NOT EXISTS category_id INTEGER REFERENCES categories(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_pi_category ON password_items(category_id);
CREATE INDEX IF NOT EXISTS idx_pi_user ON password_items(user_id);

-- Вход и регистрация: e-mail больше не нужен (остаётся пустым у новых пользователей)
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;

-- Логины не должны повторяться без учёта регистра (Dasha и dasha – один логин)
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_idx ON users (LOWER(username));

-- Категории принадлежат пользователям: у каждого пользователя свои категории,
-- название уникально только в пределах одного пользователя (без учёта регистра)
ALTER TABLE categories ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE categories DROP CONSTRAINT IF EXISTS categories_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS categories_user_name_idx ON categories (user_id, LOWER(name));

-- Перенос старых общих категорий: каждому пользователю – копия категорий, которые он использует
INSERT INTO categories (name, user_id)
SELECT DISTINCT c.name, p.user_id
FROM categories c
JOIN password_items p ON p.category_id = c.id
WHERE c.user_id IS NULL AND p.user_id IS NOT NULL
ON CONFLICT DO NOTHING;

UPDATE password_items p
SET category_id = nc.id
FROM categories oc, categories nc
WHERE p.category_id = oc.id
  AND oc.user_id IS NULL
  AND nc.user_id = p.user_id
  AND LOWER(nc.name) = LOWER(oc.name);

-- Записи без владельца теряют старую категорию, а категории без владельца удаляются
UPDATE password_items SET category_id = NULL
WHERE category_id IN (SELECT id FROM categories WHERE user_id IS NULL);
DELETE FROM categories WHERE user_id IS NULL;
ALTER TABLE categories ALTER COLUMN user_id SET NOT NULL;

-- Проверка «в категории есть записи» выполняется в конце операции:
-- так удаление пользователя вместе с его записями и категориями проходит без ошибок
ALTER TABLE password_items DROP CONSTRAINT IF EXISTS password_items_category_id_fkey;
ALTER TABLE password_items ADD CONSTRAINT password_items_category_id_fkey
  FOREIGN KEY (category_id) REFERENCES categories(id) DEFERRABLE INITIALLY DEFERRED;

-- ======================= Шифрование записей и восстановление доступа =======================

-- Ключ данных пользователя (DEK), зашифрованный мастер-ключом сервера.
-- У существующих пользователей появится при первом запуске сервера (автомиграция)
ALTER TABLE users ADD COLUMN IF NOT EXISTS enc_dek TEXT;

-- e-mail нужен для восстановления пароля: уникален без учёта регистра
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON users (LOWER(email)) WHERE email IS NOT NULL;

-- Пароль и заметки хранятся как шифртекст (он длиннее исходного значения),
-- encrypted = TRUE означает, что значения этой строки уже зашифрованы
ALTER TABLE password_items
  ALTER COLUMN password TYPE TEXT,
  ALTER COLUMN notes TYPE TEXT,
  ADD COLUMN IF NOT EXISTS encrypted BOOLEAN NOT NULL DEFAULT FALSE;

-- Коды для сброса пароля (приходят на e-mail): в базе только хэш кода.
-- Код действует 10 минут, подбор ограничен 5 попытками, после верного ввода код гасится.
-- Прежняя таблица password_resets (ссылки) больше не используется
DROP TABLE IF EXISTS password_resets;
CREATE TABLE IF NOT EXISTS password_reset_codes (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash CHAR(64) NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_prc_user ON password_reset_codes(user_id);

-- ПЗ4: избранное и настройки интерфейса (тема, язык) – хранятся в БД, а не только в браузере
CREATE TABLE IF NOT EXISTS favorites (
  user_id    INTEGER   NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id    INTEGER   NOT NULL REFERENCES password_items(id) ON DELETE CASCADE,
  position   INTEGER   NOT NULL,                 -- порядок в списке избранного
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, item_id)
);
CREATE INDEX IF NOT EXISTS idx_fav_user_pos ON favorites(user_id, position);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  theme      VARCHAR(10) NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark')),
  language   VARCHAR(5)  NOT NULL DEFAULT 'ru'    CHECK (language IN ('ru', 'en')),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
