(() => {
  const form = document.querySelector('#register-form');
  const status = document.querySelector('#register-status');
  if (!form || !status) {
    return;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    const values = new FormData(form);
    const payload = {
      firstNames: values.get('firstNames').trim(),
      lastNames: values.get('lastNames').trim(),
      username: values.get('username').trim()
    };

    status.textContent = 'Guardando tu registro...';
    status.dataset.state = 'loading';
    button.disabled = true;

    try {
      const result = await window.Vallegrande.request('/api/register', payload);
      window.Vallegrande.setCurrentUser(result.user.username);
      window.location.replace('perfil.html');
    } catch (error) {
      status.textContent = error.message;
      status.dataset.state = 'error';
      button.disabled = false;
    }
  });
})();
