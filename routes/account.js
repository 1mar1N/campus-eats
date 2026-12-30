const express = require('express');
const pool = require('../db');

// Номер пользователя req.body.userId ставит guard из токена, подменить его нельзя
const router = express.Router();
const safe = (handler) => (req, res) =>
  handler(req, res).catch((err) => {
    console.error(err);
    res.status(500).json({ message: 'Ошибка сервера' });
  });

/**
 * @swagger
 * /api/account:
 *   get:
 *     summary: Профиль, уведомления и оценки точек
 *     tags: [Account]
 *     responses:
 *       200: { description: Данные кабинета }
 *   put:
 *     summary: Изменить ФИО и группу
 *     tags: [Account]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { type: object, properties: { fullName: { type: string }, groupName: { type: string } } }
 *     responses:
 *       200: { description: Сохранено }
 */
router.get('/', safe(async (req, res) => {
  const id = req.body.userId;
  const user = await pool.query('SELECT full_name, email, role, group_name FROM users WHERE id = $1', [id]);
  const notifications = await pool.query(
    'SELECT message, is_read, created_at FROM notifications WHERE user_id = $1 ORDER BY id DESC LIMIT 20', [id]);
  const points = await pool.query(
    `SELECT dp.id, dp.name, ROUND(AVG(r.rating), 1) AS rating, COUNT(r.id)::int AS votes
     FROM dining_points dp
     LEFT JOIN reviews r ON r.dining_point_id = dp.id AND r.dish_id IS NULL
     GROUP BY dp.id ORDER BY dp.id`);
  // Показанные уведомления считаются прочитанными
  await pool.query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1', [id]);
  res.json({ user: user.rows[0], notifications: notifications.rows, points: points.rows });
}));

router.put('/', safe(async (req, res) => {
  const fullName = String(req.body.fullName || '').trim();
  if (!fullName || fullName.length > 100) return res.status(400).json({ message: 'Укажите ФИО (до 100 символов)' });
  await pool.query('UPDATE users SET full_name = $1, group_name = $2 WHERE id = $3',
    [fullName, String(req.body.groupName || '').trim().slice(0, 20) || null, req.body.userId]);
  res.json({ ok: true });
}));

/**
 * @swagger
 * /api/account/points/{id}/rating:
 *   post:
 *     summary: Оценить точку питания
 *     tags: [Account]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { type: object, properties: { rating: { type: integer } } }
 *     responses:
 *       201: { description: Оценка сохранена }
 */
router.post('/points/:id/rating', safe(async (req, res) => {
  const { userId, rating } = req.body;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ message: 'Оценка должна быть от 1 до 5' });
  }
  await pool.query('DELETE FROM reviews WHERE user_id = $1 AND dining_point_id = $2 AND dish_id IS NULL', [userId, req.params.id]);
  await pool.query('INSERT INTO reviews (user_id, dining_point_id, rating) VALUES ($1, $2, $3)', [userId, req.params.id, rating]);
  res.status(201).json({ ok: true });
}));

module.exports = router;
