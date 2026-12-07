CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(150) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20) NOT NULL CHECK (role IN ('student', 'staff', 'admin')),
  group_name    VARCHAR(20),
  created_at    TIMESTAMP DEFAULT NOW()
);

CREATE TABLE dining_points (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  building    VARCHAR(100) NOT NULL,
  description TEXT,
  manager_id  INT REFERENCES users(id)
);

CREATE TABLE dishes (
  id           SERIAL PRIMARY KEY,
  dining_point_id INT NOT NULL REFERENCES dining_points(id),
  name         VARCHAR(150) NOT NULL,
  description  TEXT,
  composition  TEXT,
  price        NUMERIC(8,2) NOT NULL CHECK (price >= 0),
  calories     INT CHECK (calories >= 0),
  photo_url    VARCHAR(255),
  category     VARCHAR(50) NOT NULL,
  is_available BOOLEAN DEFAULT TRUE
);

CREATE TABLE dietary_tags (
  id   SERIAL PRIMARY KEY,
  name VARCHAR(50) UNIQUE NOT NULL
);

CREATE TABLE dish_dietary_tags (
  dish_id INT REFERENCES dishes(id) ON DELETE CASCADE,
  tag_id  INT REFERENCES dietary_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (dish_id, tag_id)
);

CREATE TABLE pickup_slots (
  id              SERIAL PRIMARY KEY,
  dining_point_id INT NOT NULL REFERENCES dining_points(id),
  slot_time       TIMESTAMP NOT NULL,
  capacity        INT NOT NULL DEFAULT 20 CHECK (capacity > 0)
);

CREATE TABLE favorites (
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  dish_id INT REFERENCES dishes(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, dish_id)
);

CREATE TABLE orders (
  id              SERIAL PRIMARY KEY,
  user_id         INT NOT NULL REFERENCES users(id),
  dining_point_id INT NOT NULL REFERENCES dining_points(id),
  pickup_slot_id  INT NOT NULL REFERENCES pickup_slots(id),
  status          VARCHAR(20) NOT NULL DEFAULT 'accepted'
                  CHECK (status IN ('accepted', 'cooking', 'ready', 'picked_up')),
  total           NUMERIC(10,2) NOT NULL,
  created_at      TIMESTAMP DEFAULT NOW()
);

CREATE TABLE order_items (
  id         SERIAL PRIMARY KEY,
  order_id   INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  dish_id    INT NOT NULL REFERENCES dishes(id),
  quantity   INT NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(8,2) NOT NULL
);

CREATE TABLE order_status_history (
  id         SERIAL PRIMARY KEY,
  order_id   INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status     VARCHAR(20) NOT NULL,
  changed_by INT REFERENCES users(id),
  changed_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE payments (
  id         SERIAL PRIMARY KEY,
  order_id   INT UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  amount     NUMERIC(10,2) NOT NULL,
  method     VARCHAR(20) NOT NULL DEFAULT 'demo',
  paid_at    TIMESTAMP DEFAULT NOW()
);

CREATE TABLE reviews (
  id              SERIAL PRIMARY KEY,
  user_id         INT NOT NULL REFERENCES users(id),
  dish_id         INT REFERENCES dishes(id) ON DELETE CASCADE,
  dining_point_id INT REFERENCES dining_points(id) ON DELETE CASCADE,
  rating          INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment         TEXT,
  created_at      TIMESTAMP DEFAULT NOW(),
  CHECK (dish_id IS NOT NULL OR dining_point_id IS NOT NULL)
);

CREATE TABLE notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message    TEXT NOT NULL,
  is_read    BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW()
);