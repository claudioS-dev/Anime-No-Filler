import {
    fetchData,
    getAnimeObject,
    getAbsoluteEpisode,
    summarize,
} from "./animeDataFunctions.js"
import { textos } from "./textos.js"

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action !== 'processInfo') {
        console.warn('Mensaje no reconocido:', message);
        return;
    }

    // Siempre hay que responder: si no, el content script queda esperando para siempre.
    processInfo(message)
        .then(sendResponse)
        .catch((error) => {
            console.error('Error al procesar la información:', error);
            sendResponse(null);
        });
    return true;
});

// Devuelve null cuando no hay datos confiables del anime o del episodio.
async function processInfo({ animeName, slug, episode, airDate }) {
    const animeObject = getAnimeObject({ animeName, slug }, await fetchData());
    if (!animeObject) {
        return null;
    }
    const absoluteEpisode = getAbsoluteEpisode(animeObject, episode, airDate);
    const { category, note } = summarize(animeObject, episode, absoluteEpisode);
    return category && { category, title: textos[category], note };
}
