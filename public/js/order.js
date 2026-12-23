const orderId = Number(new URLSearchParams(location.search).get('id'));
const STEPS = { accepted: 'Принят', cooking: 'Готовится', ready: 'Готов к выдаче', picked_up: 'Выдан' };
const $ = (id) => document.getElementById(id);
let lastStatus = null;

function listItem(text, extraClass = '') {
  const li = document.createElement('li');
  li.className = `list-group-item ${extraClass}`;
  li.textContent = text;
  return li;
}

async function loadOrder() {
  const response = await fetch(`/api/orders/${orderId}`);
  if (!response.ok) {
    $('orderInfo').textContent = 'Заказ не найден. Вернитесь в меню.';
    return;
  }
  const order = await response.json();
  const time = new Date(order.pickup_time).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  $('orderTitle').textContent = `Заказ №${order.id}`;
  $('orderInfo').textContent = `${order.dining_point_name}, получение ${time}, сумма ${Number(order.total)} ₽`;

  const current = Object.keys(STEPS).indexOf(order.status);
  $('steps').replaceChildren(...Object.values(STEPS).map((name, index) =>
    listItem(name, index === current ? 'active' : index < current ? 'list-group-item-success' : '')));
  $('items').replaceChildren(...order.items.map((i) => listItem(`${i.name}, ${i.quantity} шт.`)));

  // Статус изменился с прошлой проверки: показываем уведомление
  if (lastStatus && lastStatus !== order.status) {
    const message = `Заказ №${order.id}: ${STEPS[order.status].toLowerCase()}`;
    $('notice').textContent = message;
    $('notice').classList.remove('d-none');
    if (window.Notification && Notification.permission === 'granted') new Notification(message);
  }
  lastStatus = order.status;
}

$('notifyButton').addEventListener('click', () => window.Notification && Notification.requestPermission());
loadOrder();
setInterval(loadOrder, 5000); // опрашиваем сервер каждые 5 секунд
