(() => {
  const username = window.Vallegrande.getCurrentUser();
  const placesContainer = document.querySelector('#visited-places');
  if (!username) {
    window.location.replace('login.html');
    return;
  }

  function setText(selector, value) {
    document.querySelectorAll(selector).forEach((element) => {
      element.textContent = value;
    });
  }

  function renderPlaces(places) {
    placesContainer.replaceChildren();
    if (!places.length) {
      const emptyMessage = document.createElement('p');
      emptyMessage.className = 'empty-state';
      emptyMessage.textContent = 'Aún no has visitado espacios. Escanea un QR para comenzar tu recorrido.';
      placesContainer.append(emptyMessage);
      return;
    }

    places.forEach((place, index) => {
      const item = document.createElement('article');
      item.className = 'stamp-item';

      const icon = document.createElement('span');
      icon.className = `stamp-icon ${['stamp-violet', 'stamp-orange', 'stamp-green'][index % 3]}`;
      icon.textContent = ['⚙', '</>', '✳'][index % 3];

      const details = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = place.name;
      const date = document.createElement('small');
      date.textContent = new Intl.DateTimeFormat('es', {
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(new Date(place.visitedAt));
      details.append(name, date);

      const visited = document.createElement('span');
      visited.className = 'stamp-earned';
      visited.textContent = 'Visitado ✓';
      item.append(icon, details, visited);
      placesContainer.append(item);
    });
  }

  document.querySelectorAll('[data-logout]').forEach((button) => {
    button.addEventListener('click', () => {
      window.Vallegrande.clearCurrentUser();
      window.location.replace('login.html');
    });
  });

  window.Vallegrande.request('/api/profile', { username })
    .then(({ user }) => {
      window.Vallegrande.renderUserHeader(user);
      setText('[data-profile-first-name]', user.firstNames.trim().split(/\s+/)[0]);
      setText('[data-profile-username]', `@${user.username}`);
      setText('[data-profile-id]', `VG-${user.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`);

      const places = Array.isArray(user.places) ? user.places : [];
      setText('[data-visited-count]', String(places.length));
      setText('[data-project-count]', String(places.length));
      setText('[data-route-status]', places.length ? 'EN CURSO' : 'SIN INICIAR');
      renderPlaces(places);
    })
    .catch((error) => {
      const message = document.createElement('p');
      message.className = 'empty-state form-status-error';
      message.textContent = error.message;
      placesContainer.replaceChildren(message);
    });
})();