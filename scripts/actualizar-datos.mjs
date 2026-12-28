// Actualiza infoAnimes.json con los episodios nuevos publicados en animefillerlist.com.
//
//   node scripts/actualizar-datos.mjs                 actualiza todas las series de FUENTES
//   node scripts/actualizar-datos.mjs one-piece ...   solo las indicadas
//   node scripts/actualizar-datos.mjs --cache <dir>   reutiliza los HTML guardados en <dir>
//
// Nunca cambia la clasificación de un episodio que ya estaba en el archivo: solo agrega
// los que faltan y las fechas de emisión.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const DATA_FILE = fileURLToPath(new URL("../infoAnimes.json", import.meta.url));
const CRAWL_DELAY_MS = 10_000; // lo exige el robots.txt del sitio
const MIN_AGREEMENT = 0.9;

// slug en animefillerlist.com -> "name" en infoAnimes.json
const FUENTES = {
  "86-eighty-six": "86: eighty-six",
  "ansatsu-kyoushitsu-assassination-classroom": "assassination classroom",
  "aoashi": "aoashi",
  "attack-titan": "shingeki no kyojin (attack on titan)",
  "beastars": "beastars",
  "black-butler": "kuroshitsuji (black butler)",
  "black-clover": "black clover",
  "blue-exorcist": "blue exorcist",
  "code-geass": "code geass",
  "d-gray-man": "d.gray-man",
  "demon-slayer-kimetsu-no-yaiba": "kimetsu no yaiba (demon slayer)",
  "detective-conan": "detective conan",
  "dr-stone": "dr. stone",
  "durarara": "durarara!!",
  "fairy-tail": "fairy tail",
  "fire-force": "fire force",
  "fruits-basket-2019": "fruits basket (2019)",
  "fullmetal-alchemist": "fullmetal alchemist",
  "gintama": "gintama",
  "goblin-slayer": "goblin slayer",
  "haikyuu": "haikyuu!!",
  "high-school-dxd": "high school dxd",
  "inuyasha": "inuyasha",
  "jojos-bizarre-adventure-tv": "jojo's bizarre adventure",
  "jujutsu-kaisen": "jujutsu kaisen",
  "made-abyss": "made in abyss",
  "mob-psycho-100": "mob psycho 100",
  "my-hero-academia": "boku no hero academia",
  "naruto-shippuden": "naruto shippuden",
  "noragami": "noragami",
  "one-piece": "one piece",
  "one-punch-man": "one-punch man",
  "psycho-pass": "psycho-pass",
  "rising-shield-hero": "the rising of the shield hero",
  "spy-x-family": "spy x family",
  "sword-art-online": "sword art online",
  "time-i-got-reincarnated-slime": "tensei shitara slime datta ken",
  "tokyo-ghoul": "tokyo ghoul",
  "vinland-saga": "vinland saga",
  "promised-neverland": "the promised neverland",
  "your-eternity": "fumetsu no anata e (to your eternity)",
};

// Crunchyroll las numera de corrido, así que no necesitan fechas.
const NUMERACION_CONTINUA = new Set(["detective-conan", "naruto-shippuden", "one-piece"]);

const LISTS = {
  manga_canon: "canonEpisodes",
  anime_canon: "canonAnimeEpisodes",
  filler: "fillerEpisodes",
  "mixed_canon/filler": "mixedEpisodes",
};
const LIST_NAMES = Object.values(LISTS);

async function readShow(slug, cacheDir) {
  const cached = cacheDir && join(cacheDir, `${slug}.html`);
  if (cached && existsSync(cached)) return readFileSync(cached, "utf8");

  const response = await fetch(`https://www.animefillerlist.com/shows/${slug}`);
  await new Promise((resolve) => setTimeout(resolve, CRAWL_DELAY_MS));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

function parseEpisodes(html) {
  const row = /<tr class="(\S+) (?:odd|even)" id="eps-(\d+)">.*?class="Date">([^<]*)</g;
  return [...html.matchAll(row)]
    .map(([, type, number, date]) => ({ number: Number(number), list: LISTS[type], date }))
    .filter((episode) => episode.list)
    .sort((a, b) => a.number - b.number);
}

const listOf = (anime, number) => LIST_NAMES.find((list) => anime[list].includes(number));
// Las fuentes discrepan a menudo entre canon y mixto; si la numeración está alineada,
// coinciden en cuáles son relleno.
const isFiller = (list) => list === "fillerEpisodes";

// Fecha de emisión de cada episodio, en orden. La extensión las usa para ubicar un episodio
// cuando el sitio reinicia la numeración en cada temporada.
function buildAirDates(episodes) {
  const airDates = Array(episodes.at(-1).number).fill(null);
  for (const { number, date } of episodes) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) airDates[number - 1] = date;
  }
  return airDates;
}

function mergeShow(slug, anime, episodes) {
  const known = episodes.filter((episode) => listOf(anime, episode.number));
  const equal = known.filter(
    (episode) => isFiller(listOf(anime, episode.number)) === isFiller(episode.list)
  );
  if (!known.length || equal.length / known.length < MIN_AGREEMENT) {
    return `omitida: solo coinciden ${equal.length} de ${known.length} episodios`;
  }

  const missing = episodes.filter((episode) => !listOf(anime, episode.number));
  for (const { number, list } of missing) anime[list].push(number);
  for (const list of LIST_NAMES) anime[list].sort((a, b) => a - b);

  // Si la fuente tiene menos episodios que el archivo, sus fechas no cubren la serie.
  const lastKnown = Math.max(...LIST_NAMES.flatMap((list) => anime[list]));
  const useDates = !NUMERACION_CONTINUA.has(slug) && episodes.at(-1).number >= lastKnown;
  if (useDates) anime.airDates = buildAirDates(episodes);
  return `+${missing.length} episodios${useDates ? ", con fechas" : ""}`;
}

function serialize(data) {
  const field = ([key, value]) => `      ${JSON.stringify(key)}: ${JSON.stringify(value)}`;
  const animes = data.animes.map(
    (anime) => `    {\n${Object.entries(anime).map(field).join(",\n")}\n    }`
  );
  return `{\n  "animes": [\n${animes.join(",\n")}\n  ]\n}\n`;
}

const args = process.argv.slice(2);
const cacheIndex = args.indexOf("--cache");
const cacheDir = cacheIndex >= 0 ? args.splice(cacheIndex, 2)[1] : null;
const slugs = args.length ? args : Object.keys(FUENTES);

const data = JSON.parse(readFileSync(DATA_FILE, "utf8"));
for (const slug of slugs) {
  try {
    const anime = data.animes.find(({ name }) => name === FUENTES[slug]);
    if (!anime) throw new Error("no está en FUENTES o en infoAnimes.json");
    const episodes = parseEpisodes(await readShow(slug, cacheDir));
    if (!episodes.length) throw new Error("no se encontraron episodios en la página");
    console.log(`${slug}: ${mergeShow(slug, anime, episodes)}`);
  } catch (error) {
    console.error(`${slug}: ERROR, ${error.message}`);
    process.exitCode = 1;
  }
}
writeFileSync(DATA_FILE, serialize(data));
