// USER_ID объявлен в profile.js
fetch(`/api/cards/favorites/${USER_ID}`)
  .then((response) => response.json())
  .then((dishes) => {
    const list = document.getElementById('favorites');
    list.replaceChildren(...dishes.map((d) => {
      const link = document.createElement('a');
      link.className = 'list-group-item list-group-item-action';
      link.href = `dish.html?id=${d.id}`;
      link.textContent = `${d.name}, ${Number(d.price)} ₽`;
      return link;
    }));
    if (!dishes.length) list.textContent = 'Пока пусто. Добавьте блюдо из его карточки.';
  });
