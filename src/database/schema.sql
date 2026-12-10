CREATE TABLE IF NOT EXISTS roles (
  id   SMALLSERIAL PRIMARY KEY,
  name VARCHAR(20) NOT NULL UNIQUE
       CHECK (name IN ('admin', 'moderator', 'user'))
);

INSERT INTO roles (name)
VALUES ('admin'), ('moderator'), ('user')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  role_id       SMALLINT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  username      VARCHAR(30)  NOT NULL,
  email         VARCHAR(254) NOT NULL,
  password_hash TEXT         NOT NULL,
  friend_code   CHAR(8)      NOT NULL UNIQUE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ===== CATEGORY LOOKUPS =====
CREATE TABLE IF NOT EXISTS spell_schools (
  id         SMALLSERIAL PRIMARY KEY,
  name       VARCHAR(40) NOT NULL,
  is_core    BOOLEAN NOT NULL DEFAULT FALSE,   -- TRUE = original 5e set
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS spell_schools_name_idx ON spell_schools (LOWER(name));
INSERT INTO spell_schools (name, is_core) VALUES
  ('Abjuration', TRUE), ('Conjuration', TRUE), ('Divination', TRUE), ('Enchantment', TRUE),
  ('Evocation', TRUE), ('Illusion', TRUE), ('Necromancy', TRUE), ('Transmutation', TRUE)
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS item_types (
  id         SMALLSERIAL PRIMARY KEY,
  name       VARCHAR(40) NOT NULL,
  is_core    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS item_types_name_idx ON item_types (LOWER(name));
INSERT INTO item_types (name, is_core) VALUES
  ('Weapon', TRUE), ('Armor', TRUE), ('Potion', TRUE), ('Ring', TRUE), ('Rod', TRUE),
  ('Scroll', TRUE), ('Staff', TRUE), ('Wand', TRUE), ('Wondrous Item', TRUE), ('Adventuring Gear', TRUE)
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS creature_types (
  id         SMALLSERIAL PRIMARY KEY,
  name       VARCHAR(40) NOT NULL,
  is_core    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS creature_types_name_idx ON creature_types (LOWER(name));
INSERT INTO creature_types (name, is_core) VALUES
  ('Aberration', TRUE), ('Beast', TRUE), ('Celestial', TRUE), ('Construct', TRUE), ('Dragon', TRUE),
  ('Elemental', TRUE), ('Fey', TRUE), ('Fiend', TRUE), ('Giant', TRUE), ('Humanoid', TRUE),
  ('Monstrosity', TRUE), ('Ooze', TRUE), ('Plant', TRUE), ('Undead', TRUE)
ON CONFLICT DO NOTHING;

-- "Other" → real category requests (workflow UI comes with the moderation commits)
CREATE TABLE IF NOT EXISTS category_requests (
  id             SERIAL PRIMARY KEY,
  kind           VARCHAR(20) NOT NULL
                 CHECK (kind IN ('spell_school', 'item_type', 'creature_type')),
  proposed_name  VARCHAR(40) NOT NULL,
  reason         TEXT NOT NULL,
  requested_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status         VARCHAR(10) NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'approved', 'rejected')),
  moderator_note TEXT,
  reviewed_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at    TIMESTAMPTZ
);
-- only one pending request per name per kind
CREATE UNIQUE INDEX IF NOT EXISTS category_requests_pending_idx
  ON category_requests (kind, LOWER(proposed_name)) WHERE status = 'pending';


-- ===== ENTRIES =====
CREATE TABLE IF NOT EXISTS spells (
  id            SERIAL PRIMARY KEY,
  owner_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  copied_from   INTEGER REFERENCES spells(id) ON DELETE SET NULL,
  name          VARCHAR(100) NOT NULL,
  description   TEXT NOT NULL,
  visibility    VARCHAR(10) NOT NULL DEFAULT 'private'
                CHECK (visibility IN ('private', 'public', 'hidden')),
  is_official   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  level         SMALLINT NOT NULL CHECK (level BETWEEN 0 AND 9),  -- 0 = cantrip
  school_id     SMALLINT REFERENCES spell_schools(id) ON DELETE RESTRICT,
  school_other  VARCHAR(40),
  casting_time  VARCHAR(50) NOT NULL,
  range_text    VARCHAR(50) NOT NULL,
  verbal        BOOLEAN NOT NULL DEFAULT FALSE,
  somatic       BOOLEAN NOT NULL DEFAULT FALSE,
  material      VARCHAR(200),              -- NULL = no material component
  duration      VARCHAR(50) NOT NULL,
  concentration BOOLEAN NOT NULL DEFAULT FALSE,
  ritual        BOOLEAN NOT NULL DEFAULT FALSE,
  higher_levels TEXT,  
  CONSTRAINT spells_school_one CHECK ((school_id IS NULL) <> (school_other IS NULL))
);

CREATE TABLE IF NOT EXISTS items (
  id            SERIAL PRIMARY KEY,
  owner_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  copied_from   INTEGER REFERENCES items(id) ON DELETE SET NULL,
  name          VARCHAR(100) NOT NULL,
  description   TEXT NOT NULL,
  visibility    VARCHAR(10) NOT NULL DEFAULT 'private'
                CHECK (visibility IN ('private', 'public', 'hidden')),
  is_official   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  item_type_id    SMALLINT REFERENCES item_types(id) ON DELETE RESTRICT,
  item_type_other VARCHAR(40),
  rarity        VARCHAR(10) NOT NULL CHECK (rarity IN ('common','uncommon','rare',
                  'very rare','legendary','artifact')),
  requires_attunement BOOLEAN NOT NULL DEFAULT FALSE,
  attunement_note     VARCHAR(100),        -- e.g. "by a cleric"
  weight_lb     NUMERIC(7,2) CHECK (weight_lb >= 0),
  cost_gp       NUMERIC(12,2) CHECK (cost_gp >= 0),
  CONSTRAINT items_type_one CHECK ((item_type_id IS NULL) <> (item_type_other IS NULL))
);

CREATE TABLE IF NOT EXISTS monsters (
  id            SERIAL PRIMARY KEY,
  owner_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  copied_from   INTEGER REFERENCES monsters(id) ON DELETE SET NULL,
  name          VARCHAR(100) NOT NULL,
  description   TEXT NOT NULL,
  visibility    VARCHAR(10) NOT NULL DEFAULT 'private'
                CHECK (visibility IN ('private', 'public', 'hidden')),
  is_official   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  size          VARCHAR(10) NOT NULL CHECK (size IN ('tiny','small','medium','large','huge','gargantuan')),
  creature_type_id    SMALLINT REFERENCES creature_types(id) ON DELETE RESTRICT,
  creature_type_other VARCHAR(40),
  alignment     VARCHAR(30),
  armor_class   SMALLINT NOT NULL CHECK (armor_class BETWEEN 1 AND 30),
  hit_points    INTEGER NOT NULL CHECK (hit_points > 0),
  hit_dice      VARCHAR(20),               -- e.g. "8d10 + 16"
  speed         VARCHAR(100) NOT NULL,     -- e.g. "30 ft., fly 60 ft."
  str_score     SMALLINT NOT NULL CHECK (str_score BETWEEN 1 AND 30),
  dex_score     SMALLINT NOT NULL CHECK (dex_score BETWEEN 1 AND 30),
  con_score     SMALLINT NOT NULL CHECK (con_score BETWEEN 1 AND 30),
  int_score     SMALLINT NOT NULL CHECK (int_score BETWEEN 1 AND 30),
  wis_score     SMALLINT NOT NULL CHECK (wis_score BETWEEN 1 AND 30),
  cha_score     SMALLINT NOT NULL CHECK (cha_score BETWEEN 1 AND 30),
  challenge_rating NUMERIC(6,3) NOT NULL CHECK (
                  challenge_rating IN (0, 0.125, 0.25, 0.5)
                  OR (challenge_rating BETWEEN 1 AND 30 AND challenge_rating = TRUNC(challenge_rating))),
  traits        TEXT,
  actions       TEXT,
  CONSTRAINT monsters_creature_type_one CHECK ((creature_type_id IS NULL) <> (creature_type_other IS NULL))
);

CREATE TABLE IF NOT EXISTS character_classes (
  id            SERIAL PRIMARY KEY,
  owner_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  copied_from   INTEGER REFERENCES character_classes(id) ON DELETE SET NULL,
  name          VARCHAR(100) NOT NULL,
  description   TEXT NOT NULL,
  visibility    VARCHAR(10) NOT NULL DEFAULT 'private'
                CHECK (visibility IN ('private', 'public', 'hidden')),
  is_official   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  hit_die       SMALLINT NOT NULL CHECK (hit_die IN (6, 8, 10, 12)),
  primary_ability      VARCHAR(50) NOT NULL,
  saving_throws        VARCHAR(50) NOT NULL,
  armor_proficiencies  VARCHAR(200),
  weapon_proficiencies VARCHAR(200),
  skill_choices        VARCHAR(200),
  spellcasting_ability VARCHAR(3) CHECK (spellcasting_ability IN ('int','wis','cha')),  -- NULL = non-caster
  features      TEXT
);

CREATE TABLE IF NOT EXISTS character_races (
  id            SERIAL PRIMARY KEY,
  owner_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  copied_from   INTEGER REFERENCES character_races(id) ON DELETE SET NULL,
  name          VARCHAR(100) NOT NULL,
  description   TEXT NOT NULL,
  visibility    VARCHAR(10) NOT NULL DEFAULT 'private'
                CHECK (visibility IN ('private', 'public', 'hidden')),
  is_official   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  size          VARCHAR(10) NOT NULL CHECK (size IN ('small','medium')),
  speed         SMALLINT NOT NULL CHECK (speed BETWEEN 0 AND 120),
  ability_bonuses VARCHAR(100) NOT NULL,   -- e.g. "+2 Dex, +1 Wis"
  darkvision    SMALLINT NOT NULL DEFAULT 0 CHECK (darkvision >= 0),
  languages     VARCHAR(200),
  traits        TEXT
);

-- Postgres doesn't index foreign keys automatically; "my entries" and browse need these
CREATE INDEX IF NOT EXISTS spells_owner_idx     ON spells (owner_id);
CREATE INDEX IF NOT EXISTS items_owner_idx      ON items (owner_id);
CREATE INDEX IF NOT EXISTS monsters_owner_idx   ON monsters (owner_id);
CREATE INDEX IF NOT EXISTS classes_owner_idx    ON character_classes (owner_id);
CREATE INDEX IF NOT EXISTS races_owner_idx      ON character_races (owner_id);
CREATE INDEX IF NOT EXISTS spells_visibility_idx   ON spells (visibility);
CREATE INDEX IF NOT EXISTS items_visibility_idx    ON items (visibility);
CREATE INDEX IF NOT EXISTS monsters_visibility_idx ON monsters (visibility);
CREATE INDEX IF NOT EXISTS classes_visibility_idx  ON character_classes (visibility);
CREATE INDEX IF NOT EXISTS races_visibility_idx    ON character_races (visibility);



CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx    ON users (LOWER(email));
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_idx ON users (LOWER(username));


-- ===== NOTIFICATIONS =====
CREATE TABLE IF NOT EXISTS notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message    VARCHAR(300) NOT NULL,
  link       VARCHAR(300)
             CHECK (link IS NULL OR (link LIKE '/%' AND link NOT LIKE '//%')),
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_unread_idx ON notifications (user_id) WHERE is_read = FALSE;


-- ===== PUBLISHING =====
CREATE TABLE IF NOT EXISTS blocked_words (
  id         SERIAL PRIMARY KEY,
  word       VARCHAR(50) NOT NULL,
  added_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS blocked_words_word_idx ON blocked_words (LOWER(word));

CREATE TABLE IF NOT EXISTS allowed_words (
  id         SERIAL PRIMARY KEY,
  word       VARCHAR(50) NOT NULL,
  added_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS allowed_words_word_idx ON allowed_words (LOWER(word));

ALTER TABLE spells            ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
ALTER TABLE items             ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
ALTER TABLE monsters          ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
ALTER TABLE character_classes ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
ALTER TABLE character_races   ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;

-- Exclusive arc: exactly one of the five entry columns is set, so each is a real FK
CREATE TABLE IF NOT EXISTS entry_visibility_history (
  id          SERIAL PRIMARY KEY,
  spell_id    INTEGER REFERENCES spells(id) ON DELETE CASCADE,
  item_id     INTEGER REFERENCES items(id) ON DELETE CASCADE,
  monster_id  INTEGER REFERENCES monsters(id) ON DELETE CASCADE,
  class_id    INTEGER REFERENCES character_classes(id) ON DELETE CASCADE,
  race_id     INTEGER REFERENCES character_races(id) ON DELETE CASCADE,
  changed_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  from_status VARCHAR(10) NOT NULL CHECK (from_status IN ('private', 'public', 'hidden')),
  to_status   VARCHAR(10) NOT NULL CHECK (to_status IN ('private', 'public', 'hidden')),
  note        VARCHAR(300),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT visibility_history_one_entry
    CHECK (num_nonnulls(spell_id, item_id, monster_id, class_id, race_id) = 1)
);
CREATE INDEX IF NOT EXISTS vis_hist_spell_idx   ON entry_visibility_history (spell_id)   WHERE spell_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS vis_hist_item_idx    ON entry_visibility_history (item_id)    WHERE item_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS vis_hist_monster_idx ON entry_visibility_history (monster_id) WHERE monster_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS vis_hist_class_idx   ON entry_visibility_history (class_id)   WHERE class_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS vis_hist_race_idx    ON entry_visibility_history (race_id)    WHERE race_id IS NOT NULL;

-- ===== FILTER OVERRIDES =====
CREATE TABLE IF NOT EXISTS filter_override_requests (
  id             SERIAL PRIMARY KEY,
  spell_id       INTEGER REFERENCES spells(id) ON DELETE CASCADE,
  item_id        INTEGER REFERENCES items(id) ON DELETE CASCADE,
  monster_id     INTEGER REFERENCES monsters(id) ON DELETE CASCADE,
  class_id       INTEGER REFERENCES character_classes(id) ON DELETE CASCADE,
  race_id        INTEGER REFERENCES character_races(id) ON DELETE CASCADE,
  requested_by   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  flagged_words  TEXT[] NOT NULL CHECK (cardinality(flagged_words) > 0),
  justification  TEXT NOT NULL,
  status         VARCHAR(10) NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'approved', 'rejected')),
  moderator_note TEXT,
  reviewed_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at    TIMESTAMPTZ,
  CONSTRAINT override_one_entry
    CHECK (num_nonnulls(spell_id, item_id, monster_id, class_id, race_id) = 1),
  CONSTRAINT override_rejection_has_note
    CHECK (status <> 'rejected' OR moderator_note IS NOT NULL)
);
-- one pending request per entry
CREATE UNIQUE INDEX IF NOT EXISTS override_pending_spell_idx   ON filter_override_requests (spell_id)   WHERE status = 'pending';
CREATE UNIQUE INDEX IF NOT EXISTS override_pending_item_idx    ON filter_override_requests (item_id)    WHERE status = 'pending';
CREATE UNIQUE INDEX IF NOT EXISTS override_pending_monster_idx ON filter_override_requests (monster_id) WHERE status = 'pending';
CREATE UNIQUE INDEX IF NOT EXISTS override_pending_class_idx   ON filter_override_requests (class_id)   WHERE status = 'pending';
CREATE UNIQUE INDEX IF NOT EXISTS override_pending_race_idx    ON filter_override_requests (race_id)    WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS override_status_idx ON filter_override_requests (status, created_at);

-- ===== CATEGORY REQUEST ADDITIONS =====
ALTER TABLE category_requests ADD COLUMN IF NOT EXISTS approved_name VARCHAR(40);

DO $$
BEGIN
  ALTER TABLE category_requests
    ADD CONSTRAINT category_rejection_has_note
    CHECK (status <> 'rejected' OR moderator_note IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;