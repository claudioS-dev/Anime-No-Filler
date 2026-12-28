import {
    determineCategory,
    fetchData,
    getAbsoluteEpisode,
    getAnimeObject,
    getFillerRanges,
    getTotalEpisodes,
    summarize,
} from "../background/animeDataFunctions.js"
import { lang, textos } from "../background/textos.js"

const SVG_NS = 'http://www.w3.org/2000/svg';
const WIDTH = 328;
// Episodios que muestra el gráfico de cerca: unos pocos ya vistos y los que vienen.
const AHEAD = { before: 3, min: 26, max: 60, top: 22, height: 40 };

const $ = (id) => document.getElementById(id);

function applyTexts() {
    document.documentElement.lang = lang;
    for (const element of document.querySelectorAll('[data-text]')) {
        element.textContent = textos[element.dataset.text];
    }
}

function draw(parent, name, attributes, text) {
    const element = document.createElementNS(SVG_NS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    if (text !== undefined) element.textContent = text;
    parent.append(element);
    return element;
}

// Junta los episodios seguidos del mismo tipo: canon, filler, mixed o unknown.
function getRuns(anime, first, last) {
    const kinds = { FILLER: 'filler', MIXED: 'mixed', CANON: 'canon', ANIME_CANON: 'canon' };
    const runs = [];
    for (let episode = first; episode <= last; episode++) {
        const kind = kinds[determineCategory(anime, episode)] ?? 'unknown';
        if (runs.at(-1)?.kind === kind) {
            runs.at(-1).to = episode;
        } else {
            runs.push({ kind, from: episode, to: episode });
        }
    }
    return runs;
}

// Un mixto se dibuja mitad historia y mitad relleno, porque eso es lo que contiene.
function drawBar(parent, kind, x, y, width, height) {
    if (kind === 'unknown') return;
    draw(parent, 'rect', { class: kind === 'filler' ? 'filler' : 'story', x, y, width, height });
    if (kind === 'mixed') {
        draw(parent, 'rect', { class: 'filler', x, y: y + height / 2, width, height: height / 2 });
    }
}

// Los episodios alrededor del actual, uno por uno.
function drawAhead(anime, absolute, resumesAt, total) {
    const { before, min, max, top, height } = AHEAD;
    const size = Math.min(max, Math.max(min, resumesAt ? resumesAt - absolute + before + 4 : 0), total);
    const first = Math.max(1, Math.min(absolute - before, total - size + 1));
    const last = first + size - 1;
    const step = Math.min(24, WIDTH / size);
    const xOf = (episode) => (episode - first) * step;
    const barWidth = step - Math.min(2, step * 0.3);

    const chart = $('ahead');
    chart.replaceChildren();
    const runs = getRuns(anime, first, last);
    for (const { kind, from, to } of runs) {
        for (let episode = from; episode <= to; episode++) {
            drawBar(chart, kind, xOf(episode), top, barWidth, height);
        }
    }

    // Marca un episodio con su número arriba y una punta que sobresale de las barras.
    const mark = (episode) => {
        const x = xOf(episode);
        draw(chart, 'rect', { class: 'now', x, y: top - 4, width: barWidth, height: 4 });
        const label = draw(chart, 'text', { class: 'key', x, y: top - 9 }, episode);
        const labelWidth = label.getComputedTextLength();
        label.setAttribute('x', Math.min(x, WIDTH - labelWidth));
    };
    mark(absolute);
    if (resumesAt && resumesAt <= last) mark(resumesAt);

    // Cada tipo se nombra una vez bajo uno de sus tramos, en vez de usar una leyenda aparte.
    // Va primero el relleno, que es lo que importa; se prefiere un tramo donde quepa el nombre.
    const placed = [];
    for (const kind of ['filler', 'mixed', 'canon']) {
        const own = runs.filter((run) => run.kind === kind);
        if (!own.length) continue;
        const label = draw(chart, 'text', { class: kind === 'canon' ? '' : 'of-filler', y: top + height + 17 }, textos[kind]);
        const labelWidth = label.getComputedTextLength();
        const isFree = (x) => x + labelWidth <= WIDTH
            && placed.every(([start, end]) => x >= end + 8 || x + labelWidth + 8 <= start);
        const inside = own.flatMap(({ from, to }) =>
            [xOf(from), ...placed.map(([, end]) => end + 8)]
                .filter((x) => x >= xOf(from) && x + labelWidth <= xOf(to + 1)));
        const x = inside.find(isFree) ?? own.map(({ from }) => xOf(from)).find(isFree);
        if (x === undefined) {
            label.remove();
        } else {
            label.setAttribute('x', x);
            placed.push([x, x + labelWidth]);
        }
    }
    chart.setAttribute('aria-label', runs.map(({ kind, from, to }) =>
        `${from === to ? from : `${from}–${to}`}: ${textos[kind] ?? textos.unknown}`).join(', '));
}

// La serie completa en proporción, con la posición actual.
function drawRail(anime, absolute, total) {
    const rail = $('rail');
    rail.replaceChildren();
    const xOf = (episode) => ((episode - 1) / total) * WIDTH;
    const runs = getRuns(anime, 1, total);
    for (const { from, to } of runs.filter(({ kind }) => kind !== 'unknown')) {
        draw(rail, 'rect', { class: 'story', x: xOf(from), y: 4, width: xOf(to + 1) - xOf(from), height: 10 });
    }
    for (const { kind, from, to } of runs.filter(({ kind }) => kind === 'filler' || kind === 'mixed')) {
        const width = Math.max(1, xOf(to + 1) - xOf(from));
        const height = kind === 'filler' ? 10 : 5;
        draw(rail, 'rect', { class: 'filler', x: xOf(from), y: 14 - height, width, height });
    }
    draw(rail, 'text', { x: 0, y: 30 }, 1);
    draw(rail, 'text', { x: WIDTH, y: 30, 'text-anchor': 'end' }, total);

    if (absolute) {
        const x = Math.min(xOf(absolute), WIDTH - 3);
        draw(rail, 'rect', { class: 'now', x, y: 0, width: 3, height: 18 });
        if (x > 30 && x < WIDTH - 60) {
            draw(rail, 'text', { class: 'key', x: x + 1.5, y: 30, 'text-anchor': 'middle' }, absolute);
        }
    }
    const count = textos.count(anime.fillerEpisodes.length, total);
    rail.setAttribute('aria-label', `${textos.series}: ${count}`);
}

function renderFigures(anime, absolute, resumesAt) {
    const total = getTotalEpisodes(anime);
    const position = absolute && absolute <= total ? absolute : null;
    const ranges = getFillerRanges(anime);

    $('ahead').hidden = !position;
    if (position) {
        drawAhead(anime, position, resumesAt, total);
    }

    // En una serie corta el gráfico de cerca ya la muestra entera.
    $('whole').hidden = Boolean(position) && total <= AHEAD.min;
    $('count').textContent = ranges.length ? textos.count(anime.fillerEpisodes.length, total) : '';
    drawRail(anime, position, total);

    $('list').hidden = !ranges.length;
    $('ranges').textContent = ranges
        // U+2060 evita que un rango se corte entre dos líneas.
        .map(({ from, to }) => from === to ? from : `${from}\u2060–\u2060${to}`)
        .join(', ');
}

function renderStill(url) {
    const still = $('still');
    still.hidden = true;
    if (url) {
        still.onload = () => { still.hidden = false; };
        still.src = url;
    }
}

async function render() {
    const { currentEpisode } = await chrome.storage.local.get('currentEpisode');
    $('empty').hidden = Boolean(currentEpisode);
    $('episode').hidden = !currentEpisode;
    if (!currentEpisode) {
        return;
    }

    const { animeName, episode, airDate, imgURL } = currentEpisode;
    const anime = getAnimeObject(currentEpisode, await fetchData());
    const absolute = anime && getAbsoluteEpisode(anime, episode, airDate);
    const { category, resumesAt, note } = anime
        ? summarize(anime, episode, absolute)
        : { category: null, resumesAt: null, note: textos.noSeries };

    renderStill(imgURL);
    $('series').textContent = animeName;
    $('number').textContent = textos.episode(episode)
        + (absolute && absolute !== episode ? `, ${textos.overall(absolute)}` : '');
    $('verdict').textContent = textos[category ?? 'unknown'];
    $('note').textContent = note;
    $('figures').hidden = !anime;
    if (anime) {
        renderFigures(anime, absolute, resumesAt);
    }
}

async function setupToggle() {
    const toggle = $('ToggleSwitch');
    const { skipButtonState } = await chrome.storage.local.get('skipButtonState');
    toggle.checked = Boolean(skipButtonState);
    toggle.addEventListener('change', () => {
        chrome.storage.local.set({ skipButtonState: toggle.checked });
    });
}

applyTexts();
setupToggle();
render();
chrome.storage.onChanged.addListener((changes) => {
    if (changes.currentEpisode) render();
});
