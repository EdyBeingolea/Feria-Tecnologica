# Vallegrande · Festival de Proyectos Tecnológicos

Aplicación web para registrar usuarios y guardar en Google Sheets los espacios del festival que visitan mediante QR. La aplicación se sirve desde un contenedor Docker; el navegador solo se comunica con el servidor local y este reenvía las operaciones a Google Apps Script.

## Conectar Google Sheets

1. Abre la hoja `1UKeGdxrG68_iK1QkU2gdBffziWQ0He0K-keRp6KMEFI` y confirma que la primera pestaña tenga estos encabezados, en este orden:

   `ID`, `FECHA REGISTRO`, `NOMBRES COMPLETOS`, `APELLIDOS COMPLETOS`, `NOMBRE USUARIO`, `LUGARES RECORRIDOS`

2. En [script.google.com](https://script.google.com), abre el proyecto que tiene la implementación web y reemplaza el contenido de `Code.gs` con `appsscript/Code.gs` de este proyecto. Guarda los cambios.
3. En el archivo local `.env` encontrarás un `SHEETS_API_TOKEN` generado para esta instalación. Copia ese mismo valor en **Configuración del proyecto → Propiedades del script**, con el nombre `API_TOKEN`. No lo compartas ni lo publiques.
4. Despliega el proyecto como **Aplicación web**, ejecutando como tu cuenta y permitiendo el acceso requerido por el servidor. Copia la URL `/exec` del despliegue.
5. El `.env` ya está configurado con la URL desplegada que compartiste. Si creas otro despliegue, actualiza `SHEETS_API_URL` en ese archivo local. `.env.example` es solo una plantilla pública y no contiene el token privado.
6. Ejecuta `docker compose up --build` y abre `http://localhost:8080`.

Apps Script usa la primera pestaña de la hoja y valida el encabezado antes de escribir. Si la pestaña está completamente vacía, crea los encabezados automáticamente. La identidad de las personas no se verifica contra una lista institucional: el acceso se realiza únicamente con el nombre de usuario, como se solicitó.

## Códigos QR de proyectos

El escáner guarda el contenido exacto de cada QR (texto, código o URL) en `LUGARES RECORRIDOS` si contiene al menos 3 caracteres. No limita la longitud a 2048 caracteres. Los QR repetidos no se vuelven a registrar. El escáner usa `BarcodeDetector` cuando el navegador lo soporta; también se puede pegar el contenido manualmente.

El acceso a la cámara requiere un contexto seguro (HTTPS) en dispositivos móviles; `localhost` suele estar permitido para desarrollo.
