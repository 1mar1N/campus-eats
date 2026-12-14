const express = require('express');
const pool = require('../db');

const router = express.Router();

/**
 * @swagger
 * /api/orders:
 *   post:
 *     summary: Создание заказа
 *     tags: [Orders]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, diningPointId, pickupSlotId, items]
 *             properties:
 *               userId: { type: integer }
 *               diningPointId: { type: integer }
 *               pickupSlotId: { type: integer }
 *               items:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     dishId: { type: integer }
 *                     quantity: { type: integer }
 *     responses:
 *       201:
 *         description: Заказ создан
 *       400:
 *         description: Ошибка в данных заказа
 */
router.post('/', async (req, res) => {
  const { userId, diningPointId, pickupSlotId, items } = req.body;

  if (!userId || !diningPointId || !pickupSlotId || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'Не заполнены обязательные поля заказа' });
  }

  // Транзакция: либо создаётся весь заказ целиком, либо ничего
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Слот должен принадлежать выбранной точке и быть в будущем
    const slotCheck = await client.query(
      `SELECT id FROM pickup_slots
       WHERE id = $1 AND dining_point_id = $2 AND slot_time > NOW()`,
      [pickupSlotId, diningPointId]
    );
    if (slotCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'Слот недоступен для выбранной точки' });
    }

    // Цены берём из базы, а не из запроса клиента
    const dishIds = items.map((i) => i.dishId);
    const dishes = await client.query(
      `SELECT id, price FROM dishes
       WHERE id = ANY($1) AND dining_point_id = $2 AND is_available = TRUE`,
      [dishIds, diningPointId]
    );
    if (dishes.rows.length !== dishIds.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'Некоторые блюда недоступны в этой точке' });
    }
    const priceById = new Map(dishes.rows.map((d) => [d.id, Number(d.price)]));

    // Считаем итог на сервере
    let total = 0;
    for (const item of items) {
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ message: 'Количество должно быть целым и больше нуля' });
      }
      total += priceById.get(item.dishId) * item.quantity;
    }

    const orderResult = await client.query(
      `INSERT INTO orders (user_id, dining_point_id, pickup_slot_id, status, total)
       VALUES ($1, $2, $3, 'accepted', $4)
       RETURNING id, status, total, created_at`,
      [userId, diningPointId, pickupSlotId, total]
    );
    const order = orderResult.rows[0];

    for (const item of items) {
      await client.query(
        `INSERT INTO order_items (order_id, dish_id, quantity, unit_price)
         VALUES ($1, $2, $3, $4)`,
        [order.id, item.dishId, item.quantity, priceById.get(item.dishId)]
      );
    }

    // Первый статус в историю
    await client.query(
      `INSERT INTO order_status_history (order_id, status, changed_by)
       VALUES ($1, 'accepted', $2)`,
      [order.id, userId]
    );

    // Демо-оплата
    await client.query(
      `INSERT INTO payments (order_id, amount, method)
       VALUES ($1, $2, 'demo')`,
      [order.id, total]
    );

    await client.query('COMMIT');
    res.status(201).json(order);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ message: 'Ошибка при создании заказа' });
  } finally {
    client.release();
  }
});

module.exports = router;