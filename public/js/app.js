const searchInput = document.getElementById('searchInput');
const categorySelect = document.getElementById('categorySelect');
const tagSelect = document.getElementById('tagSelect');
const maxPriceInput = document.getElementById('maxPriceInput');
const dishList = document.getElementById('dishList');
const resultCount = document.getElementById('resultCount');

// Собирает строку запроса из заполненных фильтров
function buildQuery() {
  const params = new URLSearchParams();
  if (searchInput.value.trim()) params.set('q', searchInput.value.trim());
  if (categorySelect.value) params.set('category', categorySelect.value);
  if (tagSelect.value) params.set('tag', tagSelect.value);
  if (maxPriceInput.value) params.set('maxPrice', maxPriceInput.value);
  return params.toString();
}

// Запрашивает блюда с сервера и выводит карточки
async function loadDishes() {
  try {
    const response = await fetch(`/api/dishes?${buildQuery()}`);
    if (!response.ok) throw new Error('Ошибка сервера');
    const dishes = await response.json();

    resultCount.textContent = `Найдено блюд: ${dishes.length}`;
    dishList.innerHTML = dishes.map(renderDish).join('');
  } catch (err) {
    console.error(err);
    resultCount.textContent = 'Не удалось загрузить меню';
  }
}

// Карточка одного блюда
function renderDish(dish) {
  return `
    <div class="col-12 col-sm-6 col-lg-4">
      <div class="card h-100 shadow-sm">
        <div class="card-body">
          <h5 class="card-title">${dish.name}</h5>
          <p class="card-text text-muted small">${dish.description ?? ''}</p>
          <p class="small mb-1"><strong>Состав:</strong> ${dish.composition ?? ''}</p>
          <p class="small mb-1"><strong>Точка:</strong> ${dish.dining_point_name}</p>
          <p class="small mb-0"><strong>Калории:</strong> ${dish.calories} ккал</p>
        </div>
        <div class="card-footer d-flex justify-content-between align-items-center bg-white">
          <span class="fw-bold">${Number(dish.price).toFixed(0)} ₽</span>
          <span class="badge text-bg-secondary">${dish.category}</span>
        </div>
      </div>
    </div>`;
}

// Перезагрузка при изменении фильтров
searchInput.addEventListener('input', loadDishes);
categorySelect.addEventListener('change', loadDishes);
tagSelect.addEventListener('change', loadDishes);
maxPriceInput.addEventListener('input', loadDishes);

loadDishes();