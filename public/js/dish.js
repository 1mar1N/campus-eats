const USER_ID = 4; // демо-студент
const dishId = Number(new URLSearchParams(location.search).get('id'));
const $ = (id) => document.getElementById(id);
let dish;

async function send(url, method, body) {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) $('message').textContent = (await response.json()).message;
  else await load();
}

async function load() {
  const response = await fetch(`/api/cards/${dishId}?userId=${USER_ID}`);
  dish = await response.json();
  if (!response.ok) {
    $('message').textContent = dish.message;
    return;
  }
  $('name').textContent = dish.name;
  if (dish.photo_url) {
    $('photo').src = dish.photo_url;
    $('photo').alt = dish.name;
    $('photo').classList.remove('d-none');
  }
  const rating = dish.rating ? `оценка ${dish.rating} из 5` : 'оценок пока нет';
  $('info').textContent = `${dish.dining_point_name}, ${Number(dish.price)} ₽, ${dish.calories} ккал, ${rating}`;
  $('composition').textContent = `Состав: ${dish.composition}`;
  $('favoriteButton').textContent = dish.is_favorite ? 'Убрать из избранного' : 'В избранное';
  $('reviews').replaceChildren(...dish.reviews.map((r) => {
    const item = document.createElement('li');
    item.className = 'list-group-item';
    item.textContent = `${r.full_name}, ${r.rating} из 5. ${r.comment ?? ''}`;
    return item;
  }));
}

$('addButton').addEventListener('click', () => {
  let cart = JSON.parse(localStorage.getItem('cart') || '[]');
  if (cart.length && cart[0].pointId !== dish.dining_point_id) {
    if (!confirm('В корзине блюда из другой точки. Очистить корзину?')) return;
    cart = [];
  }
  const item = cart.find((i) => i.dishId === dish.id);
  if (item) item.quantity += 1;
  else cart.push({ dishId: dish.id, quantity: 1, name: dish.name, price: Number(dish.price), pointId: dish.dining_point_id });
  localStorage.setItem('cart', JSON.stringify(cart));
  $('message').textContent = 'Добавлено в корзину';
});
$('favoriteButton').addEventListener('click', () =>
  send(`/api/cards/${dishId}/favorite`, 'PUT', { userId: USER_ID, favorite: !dish.is_favorite }));
$('reviewButton').addEventListener('click', () =>
  send(`/api/cards/${dishId}/reviews`, 'POST', { userId: USER_ID, rating: Number($('rating').value), comment: $('comment').value.trim() }));
load();
