const express = require('express');
const pool = require('../db');

const router = express.Router();

// Сотрудник видит только свои точки, администратор видит все
async function findPoints(userId) {
  const result = await pool.query(
    `SELECT dp.id, dp.name FROM dining_points dp
     JOIN users u ON u.id = $1
     WHERE u.role = 'admin' OR (u.role = 'staff' AND dp.manager_id = u.id)
     ORDER BY dp.id`,
    [userId]
  );
  return result.rows;
}

/**
 * @swagger
 * /api/staff/dashboard:
 *   get:
 *     summary: Текущие заказы и статистика точки питания
 *     tags: [Staff]
 *     parameters:
 *       - in: query
 *         name: userId
 *         required: true
 *         schema: { type: integer }
 *       - in: query
 *         name: pointId
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Точки, заказы и статистика
 *       403:
 *         description: Нет прав
 */
router.get('/dashboard', async (req, res) => {
  try {
    const points = await findPoints(Number(req.query.userId) || 0);
    const pointId = Number(req.query.pointId) || points[0]?.id;
    if (!points.some((p) => p.id === pointId)) {
      return res.status(403).json({ message: 'Нет доступа к этой точке питания' });
    }

    // Текущие заказы: всё, что ещё не выдано, по времени получения
    const orders = await pool.query(
      `SELECT o.id, o.status, o.total, ps.slot_time AS pickup_time, u.full_name,
              string_agg(d.name || ' × ' || oi.quantity, ', ') AS items
       FROM orders o
       JOIN users u ON u.id = o.user_id
       JOIN pickup_slots ps ON ps.id = o.pickup_slot_id
       JOIN order_items oi ON oi.order_id = o.id
       JOIN dishes d ON d.id = oi.dish_id
       WHERE o.dining_point_id = $1 AND o.status <> 'picked_up'
       GROUP BY o.id, ps.slot_time, u.full_name
       ORDER BY ps.slot_time`,
      [pointId]
    );

    const totals = await pool.query(
      `SELECT COUNT(*)::int AS orders, COALESCE(SUM(total), 0) AS revenue
       FROM orders WHERE dining_point_id = $1`,
      [pointId]
    );

    const top = await pool.query(
      `SELECT d.name, SUM(oi.quantity)::int AS sold
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN dishes d ON d.id = oi.dish_id
       WHERE o.dining_point_id = $1
       GROUP BY d.name ORDER BY sold DESC, d.name LIMIT 5`,
      [pointId]
    );

    res.json({ points, pointId, orders: orders.rows, totals: totals.rows[0], top: top.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Ошибка при загрузке кабинета' });
  }
});

module.exports = router;
