// Подключается на всех страницах раньше остальных скриптов
const session = JSON.parse(localStorage.getItem('session') || 'null');
if (!session) location.href = '/login.html';
const USER_ID = session?.user.id;

function logout() {
  localStorage.removeItem('session');
  localStorage.removeItem('cart');
  location.href = '/login.html';
}

// Добавляем токен ко всем запросам к API
const originalFetch = window.fetch;
window.fetch = async (url, options = {}) => {
  const headers = { ...options.headers, Authorization: `Bearer ${session?.token}` };
  const response = await originalFetch(url, { ...options, headers });
  if (response.status === 401) logout();
  return response;
};

// Кнопки в верхней панели зависят от роли
const bar = document.querySelector('nav .container');
function addButton(text, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-outline-light btn-sm';
  button.textContent = text;
  button.addEventListener('click', action);
  bar.append(button);
}
if (session) {
  if (session.user.role !== 'student') addButton('Кабинет точки', () => { location.href = '/staff.html'; });
  addButton('Профиль', () => { location.href = '/account.html'; });
  addButton(`Выйти (${session.user.name.split(' ')[0]})`, logout);
  const select = document.getElementById('userSelect');
  if (select) select.replaceChildren(new Option(session.user.name, session.user.id));
}
