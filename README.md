# AnimeNoFiller

A Chrome extension that tells you whether the anime episode you opened on Crunchyroll is canon, mixed or filler, and where the story continues.

[Install it from the Chrome Web Store](https://chromewebstore.google.com/detail/lldnccndoaelbemalnpigenljmjanodd)

![AnimeNoFiller marks One Piece episode 131 as filler and says the story continues in episode 144](tienda/imagenes/en/1-episodio.png)

## Features

- One line above the episode title: canon, mixed or filler, and the episode where the story continues.
- A popup with the upcoming episodes, the whole series and the full list of filler.
- Optional automatic skipping of filler episodes.
- 135 series and more than 10,900 classified episodes.
- English, Spanish, Portuguese and French.
- No account, ads or tracking. See the [privacy policy](PRIVACY.md).

Classifications are based on [animefillerlist.com](https://www.animefillerlist.com/) and can vary between sources.

## Report a problem

[Open an issue](https://github.com/claudioS-dev/Anime-No-Filler/issues) with the series and episode number. If the extension is useful to you, an honest review in the store helps other people find it.

## Development

To try the extension locally, open `chrome://extensions`, enable "Developer mode", click "Load unpacked" and select this folder.

Episode data lives in `infoAnimes.json`. To add newly aired episodes, run `node scripts/actualizar-datos.mjs one-piece` (or without arguments to update every series). It waits 10 seconds between requests, as animefillerlist.com asks in its robots.txt.

To build the store package, raise `version` in `manifest.json` and run `python scripts/empaquetar.py`. Store texts and images are in `tienda/`.

AnimeNoFiller is an independent project and is not affiliated with Crunchyroll. The scenes in the store images are original illustrations.
