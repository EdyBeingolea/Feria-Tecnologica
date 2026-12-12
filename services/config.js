(() => {
  const SESSION_KEY = 'vallegrande.username';

  async function request(url, payload) {
    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch {
      throw new Error('No se pudo conectar con el servidor. Intenta nuevamente.');
    }

    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error('El servidor devolvió una respuesta no válida.');
    }

    if (!response.ok || !result.ok) {
      throw new Error(result.error || 'No se pudo completar la solicitud.');
    }
    return result;
  }

  function setCurrentUser(username) {
    localStorage.setItem(SESSION_KEY, username);
  }

  function getCurrentUser() {
    return localStorage.getItem(SESSION_KEY);
  }

  function clearCurrentUser() {
    localStorage.removeItem(SESSION_KEY);
  }

  function renderUserHeader(user) {
    const fullName = `${user.firstNames} ${user.lastNames}`.trim();
    const initials = `${user.firstNames.trim().charAt(0)}${user.lastNames.trim().charAt(0)}`.toUpperCase();
    document.querySelectorAll('[data-profile-name]').forEach((element) => {
      element.textContent = fullName;
    });
    document.querySelectorAll('[data-profile-username]').forEach((element) => {
      element.textContent = `@${user.username}`;
    });
    document.querySelectorAll('[data-profile-initials]').forEach((element) => {
      element.textContent = initials;
    });
  }

  window.Vallegrande = Object.freeze({
    request,
    setCurrentUser,
    getCurrentUser,
    clearCurrentUser,
    renderUserHeader
  });
})();