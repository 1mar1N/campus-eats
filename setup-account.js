// Запустить один раз из папки проекта: node setup-account.js
const fs = require('fs');

function edit(file, marker, changes) {
  let text = fs.readFileSync(file, 'utf8');
  if (text.includes(marker)) return console.log('уже изменён:', file);
  for (const [search, replacement] of changes) {
    if (!search.test(text)) return console.log('НЕ НАЙДЕНО место в файле:', file, search);
    text = text.replace(search, replacement);
  }
  fs.writeFileSync(file, text);
  console.log('изменён:', file);
}

edit('server.js', 'routes/account', [
  [/app\.use\('\/api\/dishes'/, "app.use('/api/account', require('./routes/account'));\napp.use('/api/dishes'"],
]);
edit('public/js/session.js', 'account.html', [
  [/  addButton\(`Выйти/, "  addButton('Профиль', () => { location.href = '/account.html'; });\n  addButton(`Выйти"],
]);
edit('routes/slots.js', 'pickup_slot_id', [
  [/slot_time > NOW\(\)/, 'slot_time > NOW()\n         AND (SELECT COUNT(*) FROM orders WHERE pickup_slot_id = pickup_slots.id) < capacity'],
]);
edit('routes/orders.js', 'Лимит мест', [
  // FOR UPDATE: два одновременных заказа не займут последнее место вдвоём
  [/slot_time > NOW\(\)`/, 'slot_time > NOW() FOR UPDATE`'],
  [/[ \t]*\/\/ Цены берём из базы/, `    // Лимит мест в слоте
    const busy = await client.query(
      \`SELECT COUNT(*) >= (SELECT capacity FROM pickup_slots WHERE id = $1) AS full
       FROM orders WHERE pickup_slot_id = $1\`,
      [pickupSlotId]
    );
    if (busy.rows[0].full) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'На это время мест нет, выберите другое' });
    }

$&`],
  [/[ \t]*await client\.query\('COMMIT'\);/, `    // Уведомление менеджеру точки о новом заказе
    await client.query(
      \`INSERT INTO notifications (user_id, message)
       SELECT manager_id, $2 FROM dining_points WHERE id = $1 AND manager_id IS NOT NULL\`,
      [diningPointId, \`Новый заказ №\${order.id}\`]
    );

$&`],
]);
