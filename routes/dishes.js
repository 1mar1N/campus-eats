const express = require('express');
const pool = require('../db');

const router = express.Router();

/**
 * @swagger
 * /api/dishes:
 *   get:
 *     summary: Список блюд с поиском и фильтрами
 *     tags: [Dishes]
 *     parameters:
 *       - in: query
 *         name: q
 *         schema: { type: string }
 *         description: Поиск по названию блюда
 *       - in: query
 *         name: category
 *         schema: { type: string }
 *         description: Категория (например, Супы, Горячее, Салаты)
 *       - in: query
 *         name: minPrice
 *         schema: { type: number }
 *       - in: query
 *         name: maxPrice
 *         schema: { type: number }
 *       - in: query
 *         name: tag
 *         schema: { type: string }
 *         description: Диетическая метка (например, Вегетарианское, Без глютена)
 *       - in: query
 *         name: pointId
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Массив блюд
 */
router.get('/', async (req, res) => {
  try {
    const { q, category, minPrice, maxPrice, tag, pointId } = req.query;

    // Базовый запрос. WHERE 1=1 позволяет добавлять условия через AND без проверки, первое ли это условие
    let sql = `
      SELECT d.id, d.name, d.description, d.composition, d.price,
             d.calories, d.photo_url, d.category, d.is_available, d.dining_point_id,
             dp.name AS dining_point_name
      FROM dishes d
      JOIN dining_points dp ON dp.id = d.dining_point_id
      WHERE d.is_available = TRUE
    `;
    const params = [];

    // Каждое условие добавляет плейсхолдер $N. Значения передаются отдельно,
    // поэтому SQL-инъекции невозможны.
    if (q) {
      params.push(`%${q}%`);
      sql += ` AND d.name ILIKE $${params.length}`;
    }
    if (category) {
      params.push(category);
      sql += ` AND d.category = $${params.length}`;
    }
    if (minPrice) {
      params.push(Number(minPrice));
      sql += ` AND d.price >= $${params.length}`;
    }
    if (maxPrice) {
      params.push(Number(maxPrice));
      sql += ` AND d.price <= $${params.length}`;
    }
    if (tag) {
      // Фильтр по диетической метке через связующую таблицу dish_dietary_tags
      params.push(tag);
      sql += ` AND d.id IN (
        SELECT ddt.dish_id FROM dish_dietary_tags ddt
        JOIN dietary_tags dt ON dt.id = ddt.tag_id
        WHERE dt.name = $${params.length}
      )`;
    }

if (pointId) {
  params.push(Number(pointId));
  sql += ` AND d.dining_point_id = $${params.length}`;
}
    sql += ' ORDER BY d.name';

    const result = await pool.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Ошибка при загрузке блюд' });
  }
});

module.exports = router;