const USER_ID = 4; // демо-студент, как на странице меню
const STATUS = { accepted: 'Принят', cooking: 'Готовится', ready: 'Готов к выдаче', picked_up: 'Выдан' };
const container = document.getElementById('orders');
const message = document.getElementById('message');
let orders = [];

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function renderOrder(order) {
  const card = element('div', 'card mb-3');
  const body = element('div', 'card-body');
  const date = new Date(order.created_at).toLocaleDateString('ru-RU');
  const items = order.items.map((i) => `${i.name} × ${i.quantity}`).join(', ');

  const link = element('a', 'h5 d-block', `Заказ №${order.id} от ${date}`);
  link.href = `order.html?id=${order.id}`;
  const button = element('button', 'btn btn-outline-primary btn-sm', 'Повторить заказ');
  button.type = 'button';
  button.addEventListener('click', () => repeatOrder(order));

  body.append(
    link,
    element('p', 'mb-1', items),
    element('p', 'text-muted small', `${order.dining_point_name}, ${Number(order.total)} ₽, статус: ${STATUS[order.status]}`),
    button
  );
  card.append(body);
  return card;
}

// Повтор заказа: кладём те же блюда в корзину по текущим ценам
function repeatOrder(order) {
  const cart = order.items
    .filter((i) => i.available)
    .map((i) => ({ dishId: i.dishId, quantity: i.quantity, name: i.name, price: Number(i.price), pointId: order.dining_point_id }));
  localStorage.setItem('cart', JSON.stringify(cart));
  location.href = '/#cart';
}

async function loadHistory() {
  try {
    const response = await fetch(`/api/users/${USER_ID}/orders`);
    if (!response.ok) throw new Error('Ошибка сервера');
    orders = await response.json();
    message.textContent = orders.length ? '' : 'Заказов пока нет. Оформите первый в меню.';
    container.replaceChildren(...orders.map(renderOrder));
  } catch (err) {
    console.error(err);
    message.textContent = 'Не удалось загрузить историю. Обновите страницу.';
  }
}

loadHistory();
