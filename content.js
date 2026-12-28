const CHECK_INTERVAL_MS = 1000;
// Tiempo que se espera a que Crunchyroll actualice los metadatos al cambiar de episodio.
const METADATA_MAX_ATTEMPTS = 5;
const VERDICT_NAME = "animeNoFiller";

const NEXT_EPISODE = '[data-t="next-episode"] a[href*="/watch/"]';

const text = (selector) => document.querySelector(selector)?.textContent.trim();

function getMetadata(watchID) {
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.textContent);
      if (data["@type"] === "TVEpisode" && data["@id"]?.includes(`/watch/${watchID}`)) {
        return data;
      }
    } catch {
      // Un bloque mal formado no impide leer los demás.
    }
  }
  return null;
}

// Devuelve null mientras la página no esté lista.
function readEpisode(attempt) {
  const watchID = location.pathname.match(/\/watch\/([^/]+)/)?.[1];
  const seriesLink = document.querySelector('[data-t="show-title-link"]');
  if (!watchID || !seriesLink) {
    return null;
  }

  // Crunchyroll navega sin recargar: hasta que los metadatos correspondan a esta URL,
  // el título puede ser todavía el del episodio anterior.
  const metadata = getMetadata(watchID);
  if (!metadata && attempt < METADATA_MAX_ATTEMPTS) {
    return null;
  }

  // "E12 - Título" o "S2 E12 - Título". No sirve cualquier número: los especiales no llevan.
  const titleNumber = text("h1")?.match(/^(?:S\d+\s*)?E(\d+)\s*[-–—]/)?.[1];
  return {
    animeName: seriesLink.textContent.trim(),
    slug: new URL(seriesLink.href).pathname.split("/").filter(Boolean).pop(),
    episode: metadata?.episodeNumber ?? (titleNumber ? parseInt(titleNumber) : null),
    airDate: metadata?.datePublished?.slice(0, 10),
  };
}

function removeVerdict() {
  document.querySelector(`[name="${VERDICT_NAME}"]`)?.remove();
}

// Una línea de texto con la tipografía del sitio: "Es relleno. La historia sigue en el episodio 144."
function showVerdict({ category, title, note }) {
  const heading = document.querySelector("h1");
  if (!heading || document.querySelector(`[name="${VERDICT_NAME}"]`)) {
    return;
  }

  const hasFiller = category === "FILLER" || category === "MIXED";
  const strong = document.createElement("strong");
  strong.textContent = `${title}.`;
  Object.assign(strong.style, { color: hasFiller ? "#ff7d92" : "#f0f2f0", fontWeight: "700" });

  const verdict = document.createElement("span");
  verdict.setAttribute("name", VERDICT_NAME);
  verdict.append(strong, ` ${note}`);
  Object.assign(verdict.style, {
    display: "block",
    color: "#b4bab6",
    fontFamily: "inherit",
    fontSize: "16px",
    lineHeight: "1.4",
    marginBlock: "4px 6px",
  });
  heading.before(verdict);
}

async function skipIfEnabled(current) {
  const { skipButtonState } = await chrome.storage.local.get("skipButtonState");
  const nextButton = document.querySelector(NEXT_EPISODE);
  if (!skipButtonState || !nextButton || location.pathname !== current.path) {
    return;
  }
  current.skipped = true;
  nextButton.click();
}

let current = { path: null };

async function checkPage() {
  if (current.path !== location.pathname) {
    removeVerdict();
    current = { path: location.pathname, attempts: 0, checked: false, info: null, skipped: false };
  }
  const page = current;

  if (!page.checked) {
    const episode = readEpisode(page.attempts++);
    if (!episode?.animeName || !episode.episode) {
      return;
    }

    const info = await chrome.runtime.sendMessage({ action: "processInfo", ...episode });
    if (location.pathname !== page.path) {
      return;
    }
    page.checked = true;
    page.info = info;

    const imgURL = document.querySelector('meta[property="og:image"]')?.content;
    await chrome.storage.local.set({ currentEpisode: { ...episode, imgURL } });
  }

  if (!page.info || location.pathname !== page.path) {
    return;
  }
  // Se revisa siempre, porque el sitio puede redibujar el título y borrar la línea.
  showVerdict(page.info);

  if (page.info.category === "FILLER" && !page.skipped) {
    await skipIfEnabled(page);
  }
}

function init() {
  if (location.hostname !== "www.crunchyroll.com") {
    return;
  }

  let busy = false;
  const interval = setInterval(async () => {
    // Al actualizar o desactivar la extensión, este script queda huérfano en la pestaña.
    if (!chrome.runtime?.id) {
      clearInterval(interval);
      return;
    }
    if (busy) {
      return;
    }
    busy = true;
    try {
      await checkPage();
    } catch (error) {
      console.error("AnimeNoFiller:", error);
    } finally {
      busy = false;
    }
  }, CHECK_INTERVAL_MS);
}

init();
