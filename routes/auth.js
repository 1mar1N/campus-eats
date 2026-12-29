const express = require('express');
const crypto = require('crypto');
const pool = require('../db');

const router = express.Router();
// Ключ подписи токена: из .env или случайный (тогда после перезапуска нужно войти заново)
const SECRET = process.env.AUTH_SECRET || crypto.randomBytes(32).toString('hex');
const sign = (data) => crypto.createHmac('sha256', SECRET).update(data).digest('base64url');

function checkPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!hash) return false;
  const actual = crypto.scryptSync(String(password), salt, 32);
  const expected = Buffer.from(hash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function readToken(req) {
  const [data, signature] = (req.headers.authorization || '').replace('Bearer ', '').split('.');
  if (!data || signature !== sign(data)) return null;
  const user = JSON.parse(Buffer.from(data, 'base64url'));
  return user.expires > Date.now() ? user : null;
}

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Вход по email и паролю
 *     tags: [Auth]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { type: object, properties: { email: { type: string, example: kuznetsov@campus.test }, password: { type: string, example: demo123 } } }
 *     responses:
 *       200: { description: Токен и данные пользователя }
 *       401: { description: Неверный email или пароль }
 */
router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  const result = await pool.query('SELECT id, full_name, role, password_hash FROM users WHERE email = $1', [email]);
  const user = result.rows[0];
  if (!user || !checkPassword(password, user.password_hash)) {
    return res.status(401).json({ message: 'Неверный email или пароль' });
  }
  const payload = { id: user.id, role: user.role, expires: Date.now() + 8 * 3600 * 1000 };
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  res.json({ token: `${data}.${sign(data)}`, user: { id: user.id, name: user.full_name, role: user.role } });
});

// Может ли пользователь работать с заказом: админ, менеджер точки или (для чтения) его автор
async function canUseOrder(user, orderId, allowOwner) {
  if (user.role === 'admin') return true;
  const result = await pool.query(
    `SELECT o.user_id, dp.manager_id FROM orders o
     JOIN dining_points dp ON dp.id = o.dining_point_id WHERE o.id = $1`,
    [Number(orderId) || 0]
  );
  const order = result.rows[0];
  if (!order) return false;
  return (user.role === 'staff' && order.manager_id === user.id) || (allowOwner && order.user_id === user.id);
}

// Проверка прав перед всеми маршрутами /api
async function guard(req, res, next) {
  const path = req.path.toLowerCase().replace(/\/+$/, '');
  const isPublic = path === '/auth/login' ||
    (req.method === 'GET' && /^\/(health|dishes|slots|cards\/\d+)$/.test(path));
  if (isPublic) return next();

  const user = readToken(req);
  if (!user) return res.status(401).json({ message: 'Войдите в систему' });
  const deny = () => res.status(403).json({ message: 'Нет доступа' });

  // Номер пользователя берём из токена, а не из того, что прислал клиент
  req.body = { ...req.body, userId: user.id, changedBy: user.id };

  const [, section, id, action] = path.split('/');
  if (section === 'users' && Number(id) !== user.id) return deny();
  if (section === 'cards' && id === 'favorites' && Number(action) !== user.id) return deny();
  if (section === 'staff' && (user.role === 'student' || Number(req.query.userId) !== user.id)) return deny();
  if (section === 'orders' && id) {
    const isRead = req.method === 'GET';
    if (!(await canUseOrder(user, id, isRead))) return deny();
  }
  next();
}

module.exports = router;
module.exports.guard = guard;
