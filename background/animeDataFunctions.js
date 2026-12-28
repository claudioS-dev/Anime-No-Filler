import { textos } from './textos.js'

const DAY_MS = 24 * 60 * 60 * 1000;
// Crunchyroll y la fuente de datos pueden diferir en algunos días por la zona horaria o el preestreno.
const AIR_DATE_TOLERANCE_MS = 7 * DAY_MS;

let animesPromise;

// Chrome apaga el service worker cuando está inactivo, así que los datos se cargan bajo demanda.
export function fetchData() {
    animesPromise ??= fetch(chrome.runtime.getURL('infoAnimes.json'))
        .then((response) => response.json())
        .then((json) => json.animes)
        .catch((error) => {
            animesPromise = undefined;
            throw error;
        });
    return animesPromise;
}

function normalize(text) {
    return (text ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f'’]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

// El slug de la URL no cambia con el idioma del sitio; el título visible sí.
export function getAnimeObject({ animeName, slug }, animes) {
    const keys = [normalize(slug), normalize(animeName)].filter(Boolean);
    for (const key of keys) {
        const anime =
            animes.find((anime) => anime.slugs?.includes(key)) ??
            animes.find((anime) => normalize(anime.name) === key);
        if (anime) {
            return anime;
        }
    }
    return null;
}

// Crunchyroll reinicia la numeración en cada temporada de algunas series, mientras que
// infoAnimes.json numera de corrido. La fecha de emisión dice qué episodio es en realidad.
// Devuelve null si no se puede saber: es mejor no mostrar nada que una etiqueta equivocada.
export function getAbsoluteEpisode(anime, episode, airDate) {
    const { airDates } = anime;
    if (!airDates || !airDate) {
        return episode;
    }

    const distances = airDates.map((date) =>
        date ? Math.abs(Date.parse(date) - Date.parse(airDate)) : Infinity
    );
    if (distances[episode - 1] <= AIR_DATE_TOLERANCE_MS) {
        return episode;
    }

    const closest = Math.min(...distances);
    if (closest > AIR_DATE_TOLERANCE_MS) {
        return null;
    }
    // Varios episodios pueden estrenarse el mismo día; solo importa si se clasifican distinto.
    const candidates = distances.flatMap((distance, i) => (distance === closest ? [i + 1] : []));
    const categories = new Set(candidates.map((number) => determineCategory(anime, number)));
    return categories.size === 1 ? candidates[0] : null;
}

export function determineCategory(anime, episode) {
    if (anime.canonAnimeEpisodes.includes(episode)) return 'ANIME_CANON';
    if (anime.canonEpisodes.includes(episode)) return 'CANON';
    if (anime.fillerEpisodes.includes(episode)) return 'FILLER';
    if (anime.mixedEpisodes.includes(episode)) return 'MIXED';
    return null;
}

export function getTotalEpisodes(anime) {
    return Math.max(
        ...anime.canonEpisodes,
        ...anime.canonAnimeEpisodes,
        ...anime.fillerEpisodes,
        ...anime.mixedEpisodes
    );
}

// Agrupa los episodios de relleno seguidos: [{ from: 131, to: 143 }, ...]
export function getFillerRanges(anime) {
    const ranges = [];
    for (const episode of [...anime.fillerEpisodes].sort((a, b) => a - b)) {
        const last = ranges.at(-1);
        if (last && episode === last.to + 1) {
            last.to = episode;
        } else {
            ranges.push({ from: episode, to: episode });
        }
    }
    return ranges;
}

// Resume un episodio en una frase útil: dónde sigue la historia o cuándo viene más relleno.
// absolute es su número contando todas las temporadas; episode, el que muestra el sitio.
export function summarize(anime, episode, absolute) {
    const category = determineCategory(anime, absolute);
    if (!category) {
        return { category, resumesAt: null, note: textos.noEpisode };
    }

    const sameNumbering = absolute === episode;
    if (category === 'FILLER') {
        const { to } = getFillerRanges(anime).find((range) => absolute <= range.to);
        const resumesAt = determineCategory(anime, to + 1) ? to + 1 : null;
        if (!resumesAt) {
            return { category, resumesAt, note: textos.noMoreStory };
        }
        const note = sameNumbering ? textos.resumesAt(resumesAt) : textos.resumesIn(resumesAt - absolute);
        return { category, resumesAt, note };
    }
    if (category === 'MIXED') {
        return { category, resumesAt: null, note: textos.mixedNote };
    }

    const next = getFillerRanges(anime).find(({ from }) => from > absolute);
    let note;
    if (!next && anime.fillerEpisodes.length) {
        note = textos.noMoreFiller;
    } else if (!next) {
        const mixed = anime.mixedEpisodes.length;
        note = mixed ? textos.onlyMixed(mixed) : textos.noFiller;
    } else {
        note = sameNumbering ? textos.nextFiller(next.from, next.to) : textos.nextFillerIn(next.from - absolute);
    }
    return { category, resumesAt: null, note };
}
