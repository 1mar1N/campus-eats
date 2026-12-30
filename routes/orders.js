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
       WHERE id = $1 AND dining_point_id = $2 AND slot_time > NOW() FOR UPDATE`,
      [pickupSlotId, diningPointId]
    );
    if (slotCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'Слот недоступен для выбранной точки' });
    }

    // Лимит мест в слоте
    const busy = await client.query(
      `SELECT COUNT(*) >= (SELECT capacity FROM pickup_slots WHERE id = $1) AS full
       FROM orders WHERE pickup_slot_id = $1`,
      [pickupSlotId]
    );
    if (busy.rows[0].full) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'На это время мест нет, выберите другое' });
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

    // Уведомление менеджеру точки о новом заказе
    await client.query(
      `INSERT INTO notifications (user_id, message)
       SELECT manager_id, $2 FROM dining_points WHERE id = $1 AND manager_id IS NOT NULL`,
      [diningPointId, `Новый заказ №${order.id}`]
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

/**
 * @swagger
 * /api/orders/{id}:
 *   get:
 *     summary: Заказ с позициями и историей статусов
 *     tags: [Orders]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Заказ найден
 *       404:
 *         description: Заказ не найден
 */
router.get('/:id', async (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId)) {
    return res.status(400).json({ message: 'Некорректный номер заказа' });
  }

  try {
    // Основные данные заказа: точка и время получения
    const orderResult = await pool.query(
      `SELECT o.id, o.status, o.total, o.created_at,
              dp.name AS dining_point_name,
              ps.slot_time AS pickup_time
       FROM orders o
       JOIN dining_points dp ON dp.id = o.dining_point_id
       JOIN pickup_slots ps ON ps.id = o.pickup_slot_id
       WHERE o.id = $1`,
      [orderId]
    );
    if (orderResult.rows.length === 0) {
      return res.status(404).json({ message: 'Заказ не найден' });
    }

    // Позиции заказа с названиями блюд
    const itemsResult = await pool.query(
      `SELECT oi.dish_id, d.name, oi.quantity, oi.unit_price
       FROM order_items oi
       JOIN dishes d ON d.id = oi.dish_id
       WHERE oi.order_id = $1
       ORDER BY d.name`,
      [orderId]
    );

    // История статусов: по ней фронт будет показывать этапы заказа
    const historyResult = await pool.query(
      `SELECT status, changed_at
       FROM order_status_history
       WHERE order_id = $1
       ORDER BY changed_at, id`,
      [orderId]
    );

    res.json({
      ...orderResult.rows[0],
      items: itemsResult.rows,
      history: historyResult.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Ошибка при загрузке заказа' });
  }
});

// Допустимая цепочка переходов: из какого статуса в какой можно перейти
const NEXT_STATUS = {
  accepted: 'cooking',
  cooking: 'ready',
  ready: 'picked_up',
};

// Текст уведомления для клиента
const STATUS_TEXT = {
  cooking: 'готовится',
  ready: 'готов к выдаче',
  picked_up: 'выдан',
};

/**
 * @swagger
 * /api/orders/{id}/status:
 *   patch:
 *     summary: Смена статуса заказа (только сотрудник точки или админ)
 *     tags: [Orders]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status, changedBy]
 *             properties:
 *               status: { type: string, example: cooking }
 *               changedBy: { type: integer, description: id сотрудника }
 *     responses:
 *       200:
 *         description: Статус изменён
 *       403:
 *         description: Нет прав
 *       404:
 *         description: Заказ не найден
 *       409:
 *         description: Недопустимый переход статуса
 */
router.patch('/:id/status', async (req, res) => {
  const orderId = Number(req.params.id);
  const { status, changedBy } = req.body;

  if (!Number.isInteger(orderId) || !status || !changedBy) {
    return res.status(400).json({ message: 'Не заполнены обязательные поля' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Проверка роли: менять статус может только сотрудник или админ
    const staff = await client.query('SELECT role FROM users WHERE id = $1', [changedBy]);
    if (staff.rows.length === 0 || !['staff', 'admin'].includes(staff.rows[0].role)) {
      await client.query('ROLLBACK');
      return res.status(403).json({ message: 'Нет прав на изменение статуса' });
    }

    // FOR UPDATE блокирует строку заказа, чтобы два сотрудника не поменяли статус одновременно
    const current = await client.query(
      'SELECT id, status, user_id FROM orders WHERE id = $1 FOR UPDATE',
      [orderId]
    );
    if (current.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Заказ не найден' });
    }
    const order = current.rows[0];

    // Переход разрешён только на следующий шаг цепочки
    if (NEXT_STATUS[order.status] !== status) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        message: `Нельзя перевести заказ из статуса "${order.status}" в "${status}"`,
      });
    }

    await client.query('UPDATE orders SET status = $1 WHERE id = $2', [status, orderId]);

    await client.query(
      `INSERT INTO order_status_history (order_id, status, changed_by)
       VALUES ($1, $2, $3)`,
      [orderId, status, changedBy]
    );

    // Уведомление клиенту об изменении статуса
    await client.query(
      `INSERT INTO notifications (user_id, message)
       VALUES ($1, $2)`,
      [order.user_id, `Заказ №${orderId}: ${STATUS_TEXT[status]}`]
    );

    await client.query('COMMIT');
    res.json({ id: orderId, status });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ message: 'Ошибка при смене статуса' });
  } finally {
    client.release();
  }
});

module.exports = router;
