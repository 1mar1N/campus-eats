// Демо: заказ оформляется от имени студента с id = 4 (входа в систему пока нет)
const USER_ID = 4;

const $ = (id) => document.getElementById(id);
let dishes = [];
let cart = JSON.parse(localStorage.getItem('cart') || '[]');

// Экранирование текста из базы, чтобы он не выполнялся как HTML (защита от XSS)
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}

async function loadDishes() {
  const params = new URLSearchParams();
  if ($('searchInput').value.trim()) params.set('q', $('searchInput').value.trim());
  if ($('categorySelect').value) params.set('category', $('categorySelect').value);
  if ($('tagSelect').value) params.set('tag', $('tagSelect').value);
  if ($('maxPriceInput').value) params.set('maxPrice', $('maxPriceInput').value);
  if ($('pointSelect').value) params.set('pointId', $('pointSelect').value);

  try {
    const response = await fetch(`/api/dishes?${params}`);
    if (!response.ok) throw new Error('Ошибка сервера');
    dishes = await response.json();
    $('resultCount').textContent = `Найдено блюд: ${dishes.length}`;
    $('dishList').innerHTML = dishes.map(renderDish).join('');
  } catch (err) {
    console.error(err);
    $('resultCount').textContent = 'Не удалось загрузить меню';
  }
}

function renderDish(dish) {
  return `
    <div class="col-12 col-sm-6 col-lg-4">
      <div class="card h-100">
      ${dish.photo_url ? `<img src="${dish.photo_url}" class="card-img-top" alt="${escapeHtml(dish.name)}" style="height: 180px; object-fit: cover">` : ''}
        <div class="card-body">
          <h5 class="card-title"><a href="dish.html?id=${dish.id}">${escapeHtml(dish.name)}</a></h5>
          <p class="text-muted small">${escapeHtml(dish.description)}</p>
          <p class="small mb-1">Состав: ${escapeHtml(dish.composition)}</p>
          <p class="small mb-1">Точка: ${escapeHtml(dish.dining_point_name)}</p>
          <p class="small mb-0">${dish.calories} ккал, ${escapeHtml(dish.category)}</p>
        </div>
        <div class="card-footer d-flex justify-content-between align-items-center">
          <span class="fw-bold">${Number(dish.price)} ₽</span>
          <button type="button" class="btn btn-primary btn-sm" data-add="${dish.id}">В корзину</button>
        </div>
      </div>
    </div>`;
}

function addToCart(dishId) {
  const dish = dishes.find((d) => d.id === dishId);
  // Один заказ оформляется только в одной точке питания
  if (cart.length && cart[0].pointId !== dish.dining_point_id) {
    if (!confirm('В корзине блюда из другой точки. Очистить корзину?')) return;
    cart = [];
  }
  const item = cart.find((i) => i.dishId === dishId);
  if (item) item.quantity += 1;
  else cart.push({ dishId, quantity: 1, name: dish.name, price: Number(dish.price), pointId: dish.dining_point_id });
  saveCart();
}

function changeQuantity(dishId, delta) {
  const item = cart.find((i) => i.dishId === dishId);
  item.quantity += delta;
  cart = cart.filter((i) => i.quantity > 0);
  saveCart();
}

function saveCart() {
  localStorage.setItem('cart', JSON.stringify(cart));
  renderCart();
}

function renderCart() {
  $('cartItems').innerHTML = cart.map((i) => `
    <div class="d-flex justify-content-between align-items-center mb-2">
      <span>${escapeHtml(i.name)}, ${i.price} ₽</span>
      <span class="text-nowrap">
        <button type="button" class="btn btn-outline-secondary btn-sm" data-minus="${i.dishId}">−</button>
        <span class="mx-2">${i.quantity}</span>
        <button type="button" class="btn btn-outline-secondary btn-sm" data-plus="${i.dishId}">+</button>
      </span>
    </div>`).join('') || '<p class="text-muted">Добавьте блюда из меню</p>';

  $('cartCount').textContent = cart.reduce((sum, i) => sum + i.quantity, 0);
  $('cartTotal').textContent = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);
  $('orderButton').disabled = cart.length === 0;
  loadSlots();
}

async function loadSlots() {
  const select = $('slotSelect');
  if (!cart.length) {
    select.innerHTML = '';
    return;
  }
  const response = await fetch(`/api/slots?diningPointId=${cart[0].pointId}`);
  const slots = await response.json();
  const selected = select.value;
  select.innerHTML = slots.slice(0, 26).map((s) => {
    const time = new Date(s.slot_time).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    return `<option value="${s.id}">${time}</option>`;
  }).join('');
  if (slots.some((s) => String(s.id) === selected)) select.value = selected;
}

async function createOrder() {
  $('orderError').textContent = '';
  if (!$('slotSelect').value) {
    $('orderError').textContent = 'Нет свободного времени получения';
    return;
  }
  const response = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: USER_ID,
      diningPointId: cart[0].pointId,
      pickupSlotId: Number($('slotSelect').value),
      items: cart.map((i) => ({ dishId: i.dishId, quantity: i.quantity })),
    }),
  });
  const data = await response.json();
  if (!response.ok) {
    $('orderError').textContent = data.message;
    return;
  }
  localStorage.removeItem('cart');
  location.href = `order.html?id=${data.id}`;
}

document.addEventListener('click', (event) => {
  const { add, plus, minus } = event.target.dataset;
  if (add) addToCart(Number(add));
  if (plus) changeQuantity(Number(plus), 1);
  if (minus) changeQuantity(Number(minus), -1);
});
['searchInput', 'maxPriceInput'].forEach((id) => $(id).addEventListener('input', loadDishes));
['pointSelect', 'categorySelect', 'tagSelect'].forEach((id) => $(id).addEventListener('change', loadDishes));
$('orderButton').addEventListener('click', createOrder);

loadDishes();
renderCart();
