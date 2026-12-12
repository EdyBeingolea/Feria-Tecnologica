(() => {
  const form = document.querySelector('#login-form');
  const status = document.querySelector('#login-status');
  if (!form || !status) {
    return;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    const username = new FormData(form).get('username').trim();
    status.textContent = 'Buscando tu usuario...';
    status.dataset.state = 'loading';
    button.disabled = true;

    try {
      const result = await window.Vallegrande.request('/api/login', { username });
      window.Vallegrande.setCurrentUser(result.user.username);
      window.location.replace('perfil.html');
    } catch (error) {
      status.textContent = error.message;
      status.dataset.state = 'error';
      button.disabled = false;
    }
  });
})();