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

ALTER TABLE users ALTER COLUMN email DROP NOT NULL;

DROP INDEX IF EXISTS users_username_lower_idx;

ALTER TABLE categories ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE categories DROP CONSTRAINT IF EXISTS categories_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS categories_user_name_idx ON categories (user_id, LOWER(name));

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

UPDATE password_items SET category_id = NULL
WHERE category_id IN (SELECT id FROM categories WHERE user_id IS NULL);
DELETE FROM categories WHERE user_id IS NULL;
ALTER TABLE categories ALTER COLUMN user_id SET NOT NULL;

ALTER TABLE password_items DROP CONSTRAINT IF EXISTS password_items_category_id_fkey;
ALTER TABLE password_items ADD CONSTRAINT password_items_category_id_fkey
  FOREIGN KEY (category_id) REFERENCES categories(id) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE users ADD COLUMN IF NOT EXISTS enc_dek TEXT;

ALTER TABLE users ADD COLUMN IF NOT EXISTS pwd_scheme SMALLINT NOT NULL DEFAULT 1;


CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON users (LOWER(email)) WHERE email IS NOT NULL;

ALTER TABLE password_items
  ALTER COLUMN password TYPE TEXT,
  ALTER COLUMN notes TYPE TEXT,
  ADD COLUMN IF NOT EXISTS encrypted BOOLEAN NOT NULL DEFAULT FALSE;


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
