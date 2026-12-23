const express = require('express');
const pool = require('../db');

const router = express.Router();

/**
 * @swagger
 * /api/users/{id}/orders:
 *   get:
 *     summary: История заказов пользователя
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Массив заказов с позициями
 */
router.get('/:id/orders', async (req, res) => {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId)) {
    return res.status(400).json({ message: 'Некорректный номер пользователя' });
  }
  try {
    // json_agg собирает позиции каждого заказа в массив, чтобы обойтись одним запросом
    const result = await pool.query(
      `SELECT o.id, o.status, o.total, o.created_at, o.dining_point_id,
              dp.name AS dining_point_name,
              json_agg(json_build_object(
                'dishId', d.id, 'name', d.name, 'quantity', oi.quantity,
                'price', d.price, 'available', d.is_available
              ) ORDER BY d.name) AS items
       FROM orders o
       JOIN dining_points dp ON dp.id = o.dining_point_id
       JOIN order_items oi ON oi.order_id = o.id
       JOIN dishes d ON d.id = oi.dish_id
       WHERE o.user_id = $1
       GROUP BY o.id, dp.name
       ORDER BY o.created_at DESC`,
      [userId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Ошибка при загрузке истории' });
  }
});

module.exports = router;
