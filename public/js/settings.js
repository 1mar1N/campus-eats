const $ = (id) => document.getElementById(id);

function item(text, className = '') {
  const li = document.createElement('li');
  li.className = `list-group-item ${className}`;
  li.textContent = text;
  return li;
}

async function send(url, method, body) {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json();
  $('message').textContent = response.ok ? 'Сохранено' : data.message;
  if (response.ok) load();
}

async function load() {
  const data = await (await fetch('/api/account')).json();
  $('about').textContent = `${data.user.email}, роль: ${data.user.role}`;
  $('fullName').value = data.user.full_name;
  $('groupName').value = data.user.group_name ?? '';
  $('notifications').replaceChildren(...data.notifications.map((n) =>
    item(`${new Date(n.created_at).toLocaleString('ru-RU')}: ${n.message}`, n.is_read ? '' : 'list-group-item-info')));
  if (!data.notifications.length) $('notifications').replaceChildren(item('Уведомлений пока нет'));
  $('points').replaceChildren(...data.points.map((point) => {
    const li = item(`${point.name}: ${point.rating ? `${point.rating} из 5 (оценок: ${point.votes})` : 'оценок пока нет'}`);
    if (session.user.role === 'student') {
      const select = document.createElement('select');
      select.className = 'form-select form-select-sm mt-2';
      select.setAttribute('aria-label', `Оценить: ${point.name}`);
      select.append(new Option('Поставить оценку', ''), ...[5, 4, 3, 2, 1].map((v) => new Option(v, v)));
      select.addEventListener('change', () => send(`/api/account/points/${point.id}/rating`, 'POST', { rating: Number(select.value) }));
      li.append(select);
    }
    return li;
  }));
}

$('saveButton').addEventListener('click', () =>
  send('/api/account', 'PUT', { fullName: $('fullName').value, groupName: $('groupName').value }));
load();
