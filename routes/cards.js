const express = require('express');
const pool = require('../db');

const router = express.Router();
// Обёртка: любая ошибка базы превращается в ответ 500, сервер не падает
const safe = (handler) => (req, res) =>
  handler(req, res).catch((err) => {
    console.error(err);
    res.status(500).json({ message: 'Ошибка сервера' });
  });

/**
 * @swagger
 * /api/cards/{id}:
 *   get:
 *     summary: Карточка блюда с рейтингом и отзывами
 *     tags: [Cards]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: query, name: userId, schema: { type: integer } }
 *     responses:
 *       200: { description: Блюдо найдено }
 *       404: { description: Блюдо не найдено }
 */
router.get('/:id', safe(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const dish = await pool.query(
    `SELECT d.*, dp.name AS dining_point_name,
            (SELECT ROUND(AVG(rating), 1) FROM reviews WHERE dish_id = d.id) AS rating,
            EXISTS (SELECT 1 FROM favorites WHERE dish_id = d.id AND user_id = $2) AS is_favorite
     FROM dishes d JOIN dining_points dp ON dp.id = d.dining_point_id
     WHERE d.id = $1`,
    [id, Number(req.query.userId) || 0]
  );
  if (!dish.rows.length) return res.status(404).json({ message: 'Блюдо не найдено' });
  const reviews = await pool.query(
    `SELECT u.full_name, r.rating, r.comment FROM reviews r
     JOIN users u ON u.id = r.user_id WHERE r.dish_id = $1 ORDER BY r.created_at DESC`,
    [id]
  );
  res.json({ ...dish.rows[0], reviews: reviews.rows });
}));

/**
 * @swagger
 * /api/cards/{id}/reviews:
 *   post:
 *     summary: Оставить или обновить отзыв
 *     tags: [Cards]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { type: object, properties: { userId: { type: integer }, rating: { type: integer }, comment: { type: string } } }
 *     responses:
 *       201: { description: Отзыв сохранён }
 */
router.post('/:id/reviews', safe(async (req, res) => {
  const { userId, rating, comment } = req.body;
  if (!userId || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ message: 'Оценка должна быть от 1 до 5' });
  }
  // Один отзыв на блюдо от пользователя: старый заменяется новым
  await pool.query('DELETE FROM reviews WHERE user_id = $1 AND dish_id = $2', [userId, req.params.id]);
  await pool.query(
    'INSERT INTO reviews (user_id, dish_id, rating, comment) VALUES ($1, $2, $3, $4)',
    [userId, req.params.id, rating, comment || null]
  );
  res.status(201).json({ ok: true });
}));

/**
 * @swagger
 * /api/cards/{id}/favorite:
 *   put:
 *     summary: Добавить в избранное или убрать
 *     tags: [Cards]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { type: object, properties: { userId: { type: integer }, favorite: { type: boolean } } }
 *     responses:
 *       200: { description: Сохранено }
 */
router.put('/:id/favorite', safe(async (req, res) => {
  const { userId, favorite } = req.body;
  const sql = favorite
    ? 'INSERT INTO favorites (user_id, dish_id) VALUES ($1, $2) ON CONFLICT DO NOTHING'
    : 'DELETE FROM favorites WHERE user_id = $1 AND dish_id = $2';
  await pool.query(sql, [userId, req.params.id]);
  res.json({ favorite: Boolean(favorite) });
}));

/**
 * @swagger
 * /api/cards/favorites/{userId}:
 *   get:
 *     summary: Избранные блюда пользователя
 *     tags: [Cards]
 *     parameters:
 *       - { in: path, name: userId, required: true, schema: { type: integer } }
 *     responses:
 *       200: { description: Массив блюд }
 */
router.get('/favorites/:userId', safe(async (req, res) => {
  const result = await pool.query(
    `SELECT d.id, d.name, d.price FROM favorites f
     JOIN dishes d ON d.id = f.dish_id WHERE f.user_id = $1 ORDER BY d.name`,
    [req.params.userId]
  );
  res.json(result.rows);
}));

module.exports = router;
