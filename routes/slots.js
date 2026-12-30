const express = require('express');
const pool = require('../db');

const router = express.Router();

/**
 * @swagger
 * /api/slots:
 *   get:
 *     summary: Свободные слоты получения для точки питания
 *     tags: [Slots]
 *     parameters:
 *       - in: query
 *         name: diningPointId
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Массив слотов
 */
router.get('/', async (req, res) => {
  try {
    const { diningPointId } = req.query;
    if (!diningPointId) {
      return res.status(400).json({ message: 'Не указана точка питания' });
    }
    // Возвращаем только будущие слоты, где ещё есть места
    const result = await pool.query(
      `SELECT id, slot_time, capacity
       FROM pickup_slots
       WHERE dining_point_id = $1 AND slot_time > NOW()
         AND (SELECT COUNT(*) FROM orders WHERE pickup_slot_id = pickup_slots.id) < capacity
       ORDER BY slot_time`,
      [diningPointId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Ошибка при загрузке слотов' });
  }
});

module.exports = router;