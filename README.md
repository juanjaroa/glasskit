# Glasskit · Portafolio de Juan Roa

Portafolio personal construido sobre **Glasskit**, un sistema visual ligero basado en glassmorphism.
HTML, CSS y JavaScript sin frameworks ni build, con foco en semántica, accesibilidad y rendimiento.
Lo sirve un Cloudflare Worker, que también expone la API del formulario de contacto y del CV.

---

## Estructura

```
frontend/   sitio estático (servido como assets del Worker)
  index.html        página única (español; fuente también de /en/)
  i18n/en.json      textos en inglés, por sección
  partials/kit.html kit visual, cargado bajo demanda
  styles/           una hoja por componente (theme.css define los tokens de color)
  js/main.js        entrada única; un módulo por responsabilidad en js/ui/
  js/contact-form/  formulario: validación, Turnstile y envío
worker/     Cloudflare Worker (API + assets)
  src/handlers/     contact.js, cv.js, cv-refresh.js
  src/i18n.js       versión en inglés (/en/) con HTMLRewriter
  test/             tests con Vitest (@cloudflare/vitest-pool-workers)
```

## Funcionalidades

### Layout y contenido
* Header con navegación, aside con retrato y enlaces, y `main` con scroll propio en escritorio
* Secciones: intro, sobre mí, experiencia (timeline), habilidades (con niveles), enfoque, proyectos y contacto
* Tema claro/oscuro sin parpadeo al cargar, con transición circular (View Transitions)

### Idiomas
* Español en `/`, inglés en `/en/`: el Worker sirve el mismo `index.html` y reemplaza cada texto marcado con `data-i18n` / `data-i18n-attr` por su traducción de `frontend/i18n/en.json` (clave ausente = queda en español)
* Los textos que genera JS (formulario, menú, tema, copiar…) tienen su diccionario `{ es, en }` en cada módulo, según `<html lang>`
* La portada redirige a `/en/` si el navegador prefiere inglés; la elección del selector ES/EN (cookie `lang`) siempre gana
* El kit visual sigue solo en español
* Un test comprueba que cada clave del HTML tenga traducción y que `en.json` no tenga sobrantes

### Diálogos (`<dialog>` nativo, `js/ui/modal.js`)
* "Sobre mí" a pantalla completa, drawers de experiencia y de "Sobre este portafolio", y popup del CV
* Botón de cierre compartido (`.dialog-close`), cierre con Esc o clic en el velo; bottom sheet en pantallas estrechas
* Kit visual en `/#kit`: enlace compartible, se cierra con el botón "atrás"

### Formulario de contacto
* Validación accesible con mensajes en el idioma de la página y estados de éxito/error/info
* Anti-spam: Turnstile, honeypot, tiempo mínimo de llenado y rate limit por IP
* Envío con Brevo desde el Worker (`POST /api/contact`), con auto-respuesta al visitante en su idioma

### CV
* `GET /api/cv`: PDF exportado desde Google Docs y cacheado en el edge

### Accesibilidad y rendimiento
* Skip link, foco visible, tooltips accesibles (WCAG 1.4.13) y animaciones que respetan `prefers-reduced-motion`
* Carga diferida del kit, del formulario y de las hojas de los diálogos; fuentes y módulos precargados

## Desarrollo

```sh
cd worker
npm install
npm run dev    # sitio + API en local (wrangler dev)
npm test       # tests del Worker
```

Secretos del Worker (en `worker/.dev.vars` en local, nunca en el repo): `TURNSTILE_SECRET`, `BREVO_API_KEY`, `CV_DOC_ID`, entre otros (ver `worker/src/handlers/`).

## Pendiente

* Publicar los proyectos
* Contenido final del drawer "Sobre este portafolio"
