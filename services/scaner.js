(() => {
  const username = window.Vallegrande.getCurrentUser();
  const form = document.querySelector('#manual-visit-form');
  const input = document.querySelector('#project-code');
  const status = document.querySelector('#scanner-status');
  const activateCamera = document.querySelector('#activate-camera');
  const video = document.querySelector('#camera-video');
  const preview = document.querySelector('#camera-preview');
  let stream = null;
  let scanRun = 0;

  if (!username) {
    window.location.replace('login.html');
    return;
  }

  document.querySelectorAll('[data-logout]').forEach((button) => {
    button.addEventListener('click', () => {
      window.Vallegrande.clearCurrentUser();
      window.location.replace('login.html');
    });
  });

  function showStatus(message, state) {
    status.textContent = message;
    status.dataset.state = state;
  }

  async function recordVisit(projectCode) {
    if (projectCode.trim().length < 3) {
      showStatus('El código del QR debe tener al menos 3 caracteres.', 'error');
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    showStatus('Registrando tu visita...', 'loading');
    try {
      const result = await window.Vallegrande.request('/api/visit', {
        username,
        projectCode
      });
      showStatus(
        result.alreadyVisited
          ? 'Este QR ya estaba en tu pasaporte.'
          : 'Contenido del QR guardado en tu pasaporte.',
        'success'
      );
      input.value = '';
    } catch (error) {
      showStatus(error.message, 'error');
    } finally {
      submitButton.disabled = false;
    }
  }

  function stopCamera() {
    scanRun += 1;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      stream = null;
    }
    video.srcObject = null;
    preview.classList.remove('is-active');
    activateCamera.disabled = false;
  }

  async function scanWithCamera(runId, detector) {
    while (stream && runId === scanRun) {
      const codes = await detector.detect(video);
      if (codes.length) {
        const code = codes[0].rawValue;
        stopCamera();
        input.value = code;
        await recordVisit(code);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    recordVisit(input.value);
  });

  activateCamera.addEventListener('click', async () => {
    if (!('BarcodeDetector' in window)) {
      showStatus('Este navegador no permite leer QR con la cámara. Ingresa el código manualmente.', 'error');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      showStatus('La cámara requiere HTTPS o localhost. Puedes ingresar el código manualmente.', 'error');
      return;
    }

    activateCamera.disabled = true;
    showStatus('Solicitando acceso a la cámara...', 'loading');
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } }
      });
      video.srcObject = stream;
      await video.play();
      preview.classList.add('is-active');
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const runId = ++scanRun;
      showStatus('Apunta la cámara al QR del proyecto.', 'loading');
      scanWithCamera(runId, detector).catch((error) => {
        stopCamera();
        showStatus(`No se pudo leer el QR: ${error.message}`, 'error');
      });
    } catch (error) {
      stopCamera();
      showStatus(`No se pudo iniciar la cámara: ${error.message}`, 'error');
    }
  });

  window.addEventListener('pagehide', stopCamera);

  window.Vallegrande.request('/api/profile', { username })
    .then(({ user }) => window.Vallegrande.renderUserHeader(user))
    .catch((error) => showStatus(error.message, 'error'));
})();