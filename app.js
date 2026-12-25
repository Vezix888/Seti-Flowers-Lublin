const GALLERY_DIR = "assets/gallery";
const MANIFEST_URL = `${GALLERY_DIR}/manifest.json`;
const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif"]);

const SUBFOLDER_MAP = {
  slubne: "slubne",
  okazjonalne: "okazjonalne",
  specjalne: "specjalne",
  inne: "inne",
};

function makeSvgPlaceholder(title, hue) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="hsl(${hue},45%,28%)"/>
      <stop offset="100%" stop-color="hsl(${(hue + 38) % 360},55%,46%)"/>
    </linearGradient></defs>
    <rect width="800" height="1000" fill="url(#g)"/>
    <circle cx="400" cy="430" r="155" fill="rgba(255,255,255,0.16)"/>
    <text x="400" y="720" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-size="44">${title}</text>
    <text x="400" y="775" text-anchor="middle" fill="rgba(255,255,255,0.8)" font-family="sans-serif" font-size="24">Seti Flowers • podgląd</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const DEMO_PHOTOS = [
  {
    src: makeSvgPlaceholder("Bukiet ślubny", 345),
    category: "slubne",
    label: "Bukiet ślubny",
    isDemo: true,
  },
  {
    src: makeSvgPlaceholder("Kompozycja róż", 12),
    category: "okazjonalne",
    label: "Kompozycja róż",
    isDemo: true,
  },
  {
    src: makeSvgPlaceholder("Strelicja VIP", 28),
    category: "specjalne",
    label: "Strelicja VIP",
    isDemo: true,
  },
  {
    src: makeSvgPlaceholder("Pastelowy box", 322),
    category: "inne",
    label: "Pastelowy box",
    isDemo: true,
  },
  {
    src: makeSvgPlaceholder("Oprawa stołu", 355),
    category: "slubne",
    label: "Oprawa stołu",
    isDemo: true,
  },
  {
    src: makeSvgPlaceholder("Bukiet urodzinowy", 8),
    category: "okazjonalne",
    label: "Bukiet urodzinowy",
    isDemo: true,
  },
];

function initTheme() {
  const root = document.documentElement;
  const btn = document.getElementById("theme-toggle");
  const saved = localStorage.getItem("seti-theme") || "light";

  const apply = (theme) => {
    root.setAttribute("data-theme", theme);
    localStorage.setItem("seti-theme", theme);
    if (btn) btn.textContent = theme === "dark" ? "Jasny" : "Ciemny";
  };

  apply(saved);
  btn?.addEventListener("click", () => {
    apply(root.getAttribute("data-theme") === "dark" ? "light" : "dark");
  });
}

function hasAllowedExtension(filename) {
  if (typeof filename !== "string") return false;
  const clean = filename.split("?")[0].split("#")[0].trim();
  if (!clean || clean.startsWith(".")) return false;
  const dot = clean.lastIndexOf(".");
  if (dot === -1) return false;
  return ALLOWED_EXT.has(clean.slice(dot).toLowerCase());
}

function detectCategoryFromPath(relPath) {
  const parts = relPath
    .replace(/\\/g, "/")
    .toLowerCase()
    .split("/")
    .filter(Boolean);
  for (const part of parts) {
    if (SUBFOLDER_MAP[part]) return SUBFOLDER_MAP[part];
  }
  return "inne";
}

function formatLabel(filename, idx) {
  const base = filename
    .split("/")
    .pop()
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim();
  return base ? `${base} (#${idx + 1})` : `Zdjęcie #${idx + 1}`;
}

function normalizeManifestArray(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.files)) return data.files;
  return [];
}

function fromManifestList(list) {
  return list
    .map((entry) =>
      typeof entry === "string" ? entry : entry?.path || entry?.file || "",
    )
    .map((p) =>
      p
        .trim()
        .replace(/^\/+/, "")
        .replace(/^assets\/gallery\//i, ""),
    )
    .filter(hasAllowedExtension)
    .map((relPath, idx) => {
      const segments = relPath
        .split("/")
        .filter(Boolean)
        .map(encodeURIComponent);
      return {
        src: `${GALLERY_DIR}/${segments.join("/")}`,
        category: detectCategoryFromPath(relPath),
        label: formatLabel(relPath, idx),
        isDemo: false,
      };
    });
}

async function loadPhotos() {
  if (location.protocol !== "http:" && location.protocol !== "https:") {
    return { photos: DEMO_PHOTOS, source: "demo", reason: "protokół file://" };
  }

  try {
    const res = await fetch(`${MANIFEST_URL}?t=${Date.now()}`, {
      cache: "no-store",
    });
    if (!res.ok) {
      return {
        photos: DEMO_PHOTOS,
        source: "demo",
        reason: `HTTP ${res.status}`,
      };
    }

    const rawText = await res.text();
    const cleanText = rawText.replace(/^\uFEFF/, "").trim();
    if (!cleanText) {
      return { photos: DEMO_PHOTOS, source: "demo", reason: "pusty manifest" };
    }

    const data = JSON.parse(cleanText);
    const parsed = fromManifestList(normalizeManifestArray(data));
    if (!parsed.length) {
      return {
        photos: DEMO_PHOTOS,
        source: "demo",
        reason: "brak poprawnych ścieżek w manifeście",
      };
    }

    return { photos: parsed, source: "manifest", reason: "" };
  } catch {
    return {
      photos: DEMO_PHOTOS,
      source: "demo",
      reason: "błąd pobierania lub JSON",
    };
  }
}

function attachImageFallbacks(container) {
  container.querySelectorAll("img").forEach((img) => {
    img.addEventListener(
      "error",
      () => {
        if (img.dataset.fallbackApplied) return;
        img.dataset.fallbackApplied = "1";
        img.src = makeSvgPlaceholder("Brak pliku", 340);
      },
      { once: true },
    );
  });
}

function renderPreview(photos) {
  const target = document.getElementById("home-preview");
  if (!target) return;

  const tiles = photos
    .slice(0, 4)
    .map(
      (p, i) => `
    <a class="preview-card" href="gallery.html?photo=${i}" aria-label="${p.label}">
      <img src="${p.src}" alt="${p.label}" loading="lazy" decoding="async" />
    </a>
  `,
    )
    .join("");

  const moreTile = `
    <a class="preview-more" href="gallery.html" aria-label="Przejdź do galerii">
      <span>Galeria</span>
      <span class="arrow">→</span>
    </a>
  `;

  target.innerHTML = tiles + moreTile;
  attachImageFallbacks(target);
}

function initGallery(state) {
  const grid = document.getElementById("gallery-grid");
  if (!grid) return;

  const countEl = document.getElementById("gallery-count");
  const dialog = document.getElementById("lightbox");
  const lbImg = document.getElementById("lb-img");
  const lbCaption = document.getElementById("lb-caption");

  const { photos, source, reason } = state;
  let activeFilter = "all";
  let visible = photos;
  let currentIndex = 0;

  const applyFilter = () => {
    visible =
      activeFilter === "all"
        ? photos
        : photos.filter((p) => p.category === activeFilter);
    const suffix =
      source === "demo"
        ? ` • podgląd (${reason || "brak manifest.json na serwerze"})`
        : "";
    if (countEl) {
      countEl.textContent = `Wyświetlane zdjęcia: ${visible.length}${suffix}`;
    }

    if (!visible.length) {
      grid.innerHTML = `<p class="muted">Brak zdjęć w tej kategorii.</p>`;
      return;
    }

    grid.innerHTML = visible
      .map(
        (p, i) => `
      <button class="tile" type="button" data-index="${i}" aria-label="${p.label}">
        <img src="${p.src}" alt="${p.label}" loading="lazy" decoding="async" />
      </button>
    `,
      )
      .join("");
    attachImageFallbacks(grid);
  };

  const openLightbox = (index) => {
    if (!visible.length || !dialog || !lbImg || !lbCaption) return;
    currentIndex = ((index % visible.length) + visible.length) % visible.length;
    const item = visible[currentIndex];
    lbImg.src = item.src;
    lbImg.alt = item.label;
    lbCaption.textContent = `${item.label} (${currentIndex + 1} / ${visible.length})`;
    if (!dialog.open) dialog.showModal();
  };

  document.querySelectorAll(".filters .chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll(".filters .chip")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeFilter = btn.dataset.filter || "all";
      applyFilter();
    });
  });

  grid.addEventListener("click", (e) => {
    const tile = e.target.closest(".tile");
    if (!tile) return;
    openLightbox(Number(tile.dataset.index));
  });

  document
    .getElementById("lb-close")
    ?.addEventListener("click", () => dialog?.close());
  document
    .getElementById("lb-prev")
    ?.addEventListener("click", () => openLightbox(currentIndex - 1));
  document
    .getElementById("lb-next")
    ?.addEventListener("click", () => openLightbox(currentIndex + 1));
  dialog?.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog?.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") openLightbox(currentIndex - 1);
    if (e.key === "ArrowRight") openLightbox(currentIndex + 1);
  });

  applyFilter();

  const param = new URLSearchParams(location.search).get("photo");
  if (param !== null && !Number.isNaN(Number(param)) && visible.length) {
    openLightbox(Number(param));
  }
}

(async function boot() {
  initTheme();
  const state = await loadPhotos();
  renderPreview(state.photos);
  initGallery(state);
})();
