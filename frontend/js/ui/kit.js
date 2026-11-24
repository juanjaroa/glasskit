// Visual kit (#kit-dialog): behavior only. Markup is plain HTML.
//
// - Index: built from the .kit-group / .kit-section elements, with a scrollspy.
// - Live values: swatches, lengths, type sizes, contrast and media rows are
//   read from the computed styles (never typed by hand), so they follow the
//   theme and can't drift from the CSS.
// - Source blocks: [data-kit-source] stages and <template data-kit-recipe>
//   get a copyable HTML block generated from the very markup shown.
// - Proxies: the theme and custom-cursor switches inside the kit drive the
//   page's own controls (js/ui/theme-toggle.js, js/ui/cursor-toggle.js).
//
// Opening / closing the dialog is handled by modal.js; the markup is loaded on
// demand by kit-loader.js, which then calls initKit(). Live values are only
// computed while the dialog is open.

export function initKit(dialog) {
  const root = document.documentElement;
  const scroller = dialog.querySelector(".kit-content");
  const inner = dialog.querySelector(".kit-popup__inner");
  const indexEl = dialog.querySelector(".kit-index");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- Color helpers ---------- */

  // Computed colors come back as rgb()/rgba() or color(srgb …)
  function parseColor(str) {
    const num = (v, i) => (v.endsWith("%") ? parseFloat(v) / (i === 3 ? 100 : 1) : parseFloat(v));
    let m = str.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const p = m[1].replace("/", " ").split(/[\s,]+/).filter(Boolean);
      return { r: num(p[0], 0), g: num(p[1], 1), b: num(p[2], 2), a: p[3] === undefined ? 1 : num(p[3], 3) };
    }
    m = str.match(/^color\(srgb ([^)]+)\)$/);
    if (m) {
      const p = m[1].replace("/", " ").split(/\s+/).filter(Boolean).map(parseFloat);
      return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p[3] ?? 1 };
    }
    return null;
  }

  const hex = ({ r, g, b }) =>
    "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");

  const format = (c) => (c.a < 0.995 ? `${hex(c)} · ${Math.round(c.a * 100)}%` : hex(c));

  const channel = (v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const luminance = ({ r, g, b }) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const flatten = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  });

  // Resolves a CSS expression (var(--x), a literal…) as the browser would,
  // inside `scope` (tokens can be redefined locally, e.g. the projects band)
  function resolve(scope, expression, property = "color") {
    const probe = document.createElement("span");
    probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;${property}:${expression}`;
    scope.append(probe);
    const value = getComputedStyle(probe)[property];
    probe.remove();
    return value;
  }

  const scopeOf = (el) => (el.dataset.scope ? document.querySelector(el.dataset.scope) : null) ?? dialog;
  const asExpression = (s) => (s.startsWith("--") ? `var(${s})` : s);

  /* ---------- Live values ---------- */

  function refreshSwatches() {
    dialog.querySelectorAll(".kit-swatch").forEach((swatch) => {
      const chip = swatch.querySelector(".kit-swatch__chip");
      const out = swatch.querySelector(".kit-swatch__value");
      const scope = scopeOf(swatch);
      const token = swatch.dataset.token;
      const resolved = resolve(scope, token ? `var(${token})` : swatch.dataset.color);
      const color = parseColor(resolved);

      chip.style.setProperty("--sw", resolved);
      out.textContent = color ? format(color) : resolved;
      if (token) out.title = `${token}: ${getComputedStyle(scope).getPropertyValue(token).trim()}`;
    });
  }

  // data-length="--token": declared value → resolved px
  // data-raw="--token": declared value as is (unitless tokens)
  function refreshTokens() {
    dialog.querySelectorAll("[data-length]").forEach((el) => {
      const scope = scopeOf(el);
      const token = el.dataset.length;
      const declared = getComputedStyle(scope).getPropertyValue(token).trim();
      const px = resolve(scope, `var(${token})`, "padding-left");
      el.textContent = declared && declared !== px ? `${declared} → ${px}` : px;
    });
    dialog.querySelectorAll("[data-raw]").forEach((el) => {
      el.textContent = getComputedStyle(scopeOf(el)).getPropertyValue(el.dataset.raw).trim();
    });
  }

  // data-live="font-size line-height": computed values of the row's .kit-sample
  function refreshLive() {
    dialog.querySelectorAll("[data-live]").forEach((el) => {
      const sample = el.closest(".kit-row")?.querySelector(".kit-sample");
      if (!sample) return;
      const styles = getComputedStyle(sample);
      el.textContent = el.dataset.live
        .split(/\s+/)
        .map((prop) => {
          const value = styles.getPropertyValue(prop);
          if (prop === "font-family") return value.split(",")[0].replace(/["']/g, "").trim();
          if (/size|height|radius/.test(prop) && value.endsWith("px")) {
            return `${Math.round(parseFloat(value) * 10) / 10}px`;
          }
          return value;
        })
        .join(" / ");
    });
  }

  function refreshContrast() {
    dialog.querySelectorAll("tr[data-fg]").forEach((row) => {
      const bgRaw = resolve(dialog, asExpression(row.dataset.bg));
      const fgRaw = resolve(dialog, asExpression(row.dataset.fg));
      const bg = parseColor(bgRaw);
      let fg = parseColor(fgRaw);
      if (!bg || !fg) return;
      if (fg.a < 1) fg = flatten(fg, bg);

      const ratio = contrast(fg, bg);
      const sample = row.querySelector("[data-sample]");
      if (sample) {
        sample.style.color = fgRaw;
        sample.style.background = bgRaw;
      }
      row.querySelector("[data-ratio]").textContent = `${ratio.toFixed(2)}:1`;
      row.querySelector("[data-level]").textContent =
        ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : ratio >= 3 ? "Solo texto grande" : "No cumple";
    });
  }

  // data-media="(max-width: 900px)": marks the rows that match right now
  function refreshMedia() {
    dialog.querySelectorAll("[data-media]").forEach((row) => {
      if (window.matchMedia(row.dataset.media).matches) {
        row.setAttribute("aria-current", "true");
      } else {
        row.removeAttribute("aria-current");
      }
    });
  }

  function refreshStatus() {
    const isDark = root.classList.contains("dark");
    dialog.querySelectorAll("[data-kit-theme-name]").forEach((el) => (el.textContent = isDark ? "oscuro" : "claro"));
    dialog.querySelectorAll("[data-kit-rm]").forEach((el) => {
      el.textContent = reducedMotion.matches ? "activo: sin animaciones" : "inactivo: con animaciones";
    });
    dialog.querySelectorAll("[data-kit-viewport]").forEach((el) => {
      el.textContent = `${Math.round(dialog.clientWidth)} × ${Math.round(dialog.clientHeight)} px`;
    });
  }

  function refresh() {
    refreshSwatches();
    refreshTokens();
    refreshLive();
    refreshContrast();
    refreshMedia();
    refreshStatus();
  }

  /* ---------- Tables: scrollable, labelled regions ---------- */

  dialog.querySelectorAll("table.kit-spec").forEach((table) => {
    const wrap = document.createElement("div");
    wrap.className = "kit-scroll";
    wrap.tabIndex = 0;
    wrap.setAttribute("role", "region");
    wrap.setAttribute("aria-label", table.querySelector("caption")?.textContent.trim() || "Tabla");
    table.replaceWith(wrap);
    wrap.append(table);
  });

  /* ---------- Source blocks (generated from the markup on show) ---------- */

  function cleanHtml(raw) {
    const html = raw
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/\sdata-kit-[\w-]+(="[^"]*")?/g, "")
      .replace(/^\s*\n/, "")
      .replace(/\s+$/, "");
    const lines = html.split("\n");
    const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length));
    return lines.map((l) => l.slice(indent)).join("\n");
  }

  function sourceBlock(html, label, open) {
    const details = document.createElement("details");
    details.className = "kit-code";
    details.open = open;

    const summary = document.createElement("summary");
    summary.textContent = label;

    const pre = document.createElement("pre");
    const code = document.createElement("code");
    code.className = "language-html";
    code.textContent = html;
    pre.append(code);

    details.append(summary, pre);

    if (navigator.clipboard) {
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "kit-copy";
      copy.setAttribute("aria-live", "polite");
      copy.textContent = "Copiar";
      details.append(copy);
    }
    return details;
  }

  dialog.querySelectorAll("[data-kit-source]").forEach((stage) => {
    stage.after(sourceBlock(cleanHtml(stage.innerHTML), stage.dataset.kitSource || "HTML", false));
  });

  dialog.querySelectorAll("template[data-kit-recipe]").forEach((tpl) => {
    tpl.after(sourceBlock(cleanHtml(tpl.innerHTML), tpl.dataset.kitRecipe, true));
  });

  dialog.addEventListener("click", async (event) => {
    const button = event.target.closest(".kit-copy");
    if (!button) return;
    try {
      await navigator.clipboard.writeText(button.parentElement.querySelector("code").textContent);
      button.textContent = "Copiado";
    } catch {
      button.textContent = "No se pudo copiar";
    }
    setTimeout(() => (button.textContent = "Copiar"), 1600);
  });

  /* ---------- Index + scrollspy ---------- */

  const index = dialog.querySelector("[data-kit-index]");
  const sections = [...inner.querySelectorAll(".kit-section[id]")];
  const links = new Map();

  if (index) {
    const fragment = document.createDocumentFragment();
    let list = null;

    inner.querySelectorAll(".kit-group, .kit-section").forEach((node) => {
      if (node.classList.contains("kit-group")) {
        const label = document.createElement("p");
        label.className = "kit-index__group";
        label.textContent = node.dataset.group || node.querySelector("h2")?.textContent || "";
        list = document.createElement("ol");
        const group = document.createElement("div");
        group.append(label, list);
        fragment.append(group);
      } else if (list && node.id) {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = `#${node.id}`;
        link.textContent = node.querySelector("h3")?.textContent.trim() ?? node.id;
        item.append(link);
        list.append(item);
        links.set(node.id, link);
      }
    });
    index.replaceChildren(fragment);
  }

  const narrow = window.matchMedia("(max-width: 760px)");

  function setActive(id) {
    links.forEach((link, key) => {
      if (key === id) {
        link.setAttribute("aria-current", "true");
        // keep the active link inside the visible part of the index
        if (narrow.matches) {
          if (link.offsetLeft < indexEl.scrollLeft || link.offsetLeft + link.offsetWidth > indexEl.scrollLeft + indexEl.clientWidth) {
            indexEl.scrollLeft = link.offsetLeft - indexEl.clientWidth / 3;
          }
        } else {
          const top = link.offsetTop;
          if (top < indexEl.scrollTop + 48 || top + link.offsetHeight > indexEl.scrollTop + indexEl.clientHeight - 48) {
            indexEl.scrollTop = top - indexEl.clientHeight / 2;
          }
        }
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  if (sections.length && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.isIntersecting && setActive(entry.target.id)),
      { root: scroller, rootMargin: "-8% 0px -80% 0px", threshold: 0 },
    );
    sections.forEach((section) => observer.observe(section));
  }

  // the last section can be shorter than the viewport band: at the bottom it wins
  scroller.addEventListener(
    "scroll",
    () => {
      if (sections.length && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2) {
        setActive(sections[sections.length - 1].id);
      }
    },
    { passive: true },
  );

  indexEl?.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#kit-"]');
    if (!link) return;
    event.preventDefault();

    const target = document.getElementById(link.getAttribute("href").slice(1));
    if (!target) return;

    const top = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 24;
    scroller.scrollTo({ top, behavior: reducedMotion.matches ? "auto" : "smooth" });

    // keyboard users continue reading from the section they chose
    const heading = target.querySelector("h3");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    setActive(target.id);
  });

  /* ---------- Demos must not navigate or submit anything ---------- */

  dialog.addEventListener("click", (event) => {
    if (event.target.closest('a[href="#"]')) event.preventDefault();
  });

  dialog.addEventListener("submit", (event) => {
    if (event.target.closest("[data-kit-demo]")) event.preventDefault();
  });

  /* ---------- Motion demos: replay ---------- */

  dialog.addEventListener("click", (event) => {
    const play = event.target.closest(".kit-play");
    if (play) play.closest(".kit-row")?.querySelector(".kit-track")?.classList.toggle("is-on");
  });

  /* ---------- Proxies to the page's own controls ---------- */
  // Events are dispatched directly: the page behind an open modal is inert.

  function proxy(kitSwitch, pageSwitch, isOn) {
    if (!kitSwitch || !pageSwitch) return () => {};
    kitSwitch.addEventListener("change", () => {
      pageSwitch.checked = kitSwitch.checked;
      pageSwitch.dispatchEvent(new Event("change", { bubbles: true }));
    });
    return () => {
      kitSwitch.checked = isOn();
    };
  }

  const syncTheme = proxy(
    dialog.querySelector("[data-kit-theme]"),
    document.getElementById("theme-toggle"),
    () => root.classList.contains("dark"),
  );
  const syncCursors = proxy(
    dialog.querySelector("[data-kit-cursors]"),
    document.getElementById("cursor-toggle"),
    () => root.classList.contains("custom-cursors"),
  );

  /* ---------- Keep everything in sync ---------- */

  // Live values are only needed while the kit is visible
  const refreshIfOpen = () => dialog.open && refresh();

  let timer = 0;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(refreshIfOpen, 120);
  };

  // theme / cursors change <html class>; the dialog's `open` attribute marks opening
  new MutationObserver(() => {
    syncTheme();
    syncCursors();
    refreshIfOpen();
  }).observe(root, { attributes: true, attributeFilter: ["class"] });

  new MutationObserver(refreshIfOpen).observe(dialog, { attributes: true, attributeFilter: ["open"] });

  window.addEventListener("resize", later, { passive: true });
  reducedMotion.addEventListener("change", refreshIfOpen);

  syncTheme();
  syncCursors();
}
