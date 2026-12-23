const $ = (id) => document.getElementById(id);
// Текущий статус: следующий статус и подпись кнопки
const NEXT = { accepted: ['cooking', 'Начать готовить'], cooking: ['ready', 'Готов к выдаче'], ready: ['picked_up', 'Выдать'] };
const STATUS = { accepted: 'Принят', cooking: 'Готовится', ready: 'Готов к выдаче' };

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function renderOrder(order) {
  const card = element('div', 'card mb-2');
  const body = element('div', 'card-body');
  const time = new Date(order.pickup_time).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const [status, label] = NEXT[order.status];
  const button = element('button', 'btn btn-primary btn-sm', label);
  button.type = 'button';
  button.addEventListener('click', () => changeStatus(order.id, status));
  body.append(
    element('h3', 'h6', `Заказ №${order.id}, получение ${time}, ${STATUS[order.status].toLowerCase()}`),
    element('p', 'mb-1', order.items),
    element('p', 'text-muted small', `${order.full_name}, ${Number(order.total)} ₽`),
    button
  );
  card.append(body);
  return card;
}

async function load() {
  const params = new URLSearchParams({ userId: $('userSelect').value, pointId: $('pointSelect').value });
  const response = await fetch(`/api/staff/dashboard?${params}`);
  const data = await response.json();
  if (!response.ok) {
    $('message').textContent = data.message;
    return;
  }
  $('pointSelect').replaceChildren(...data.points.map((p) => new Option(p.name, p.id)));
  $('pointSelect').value = data.pointId;
  $('orders').replaceChildren(...data.orders.map(renderOrder));
  if (!data.orders.length) $('orders').textContent = 'Сейчас заказов нет';
  $('totals').textContent = `Всего заказов: ${data.totals.orders}, выручка: ${Number(data.totals.revenue)} ₽`;
  $('top').replaceChildren(...data.top.map((d) => element('li', 'list-group-item', `${d.name}: ${d.sold} шт.`)));
}

async function changeStatus(orderId, status) {
  const response = await fetch(`/api/orders/${orderId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, changedBy: Number($('userSelect').value) }),
  });
  $('message').textContent = response.ok ? '' : (await response.json()).message;
  load();
}

$('userSelect').addEventListener('change', () => {
  $('pointSelect').replaceChildren();
  $('message').textContent = '';
  load();
});
$('pointSelect').addEventListener('change', load);
load();
setInterval(load, 5000); // новые заказы появляются без перезагрузки
