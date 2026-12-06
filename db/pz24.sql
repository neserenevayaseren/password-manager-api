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
