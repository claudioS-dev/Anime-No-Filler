# Pestaña Privacidad de la consola

## Descripción de un solo propósito
AnimeNoFiller indica si el episodio de anime que el usuario abre en Crunchyroll es canon, mixto o relleno, señala en qué episodio sigue la historia y, si el usuario lo activa, pasa automáticamente los episodios de relleno.

## Justificación de storage
Guarda en el dispositivo del usuario dos datos: si activó el salto automático de relleno y el último episodio abierto (serie, número, fecha de emisión e imagen), para mostrarlo en el popup. No se envían a ningún servidor.

## Justificación del permiso de host
El script de contenido solo se ejecuta en crunchyroll.com. Lee de la página del episodio el nombre de la serie, el número, la fecha de emisión y la imagen; agrega una línea de texto sobre el título con la clasificación y, si el usuario activó el salto automático, pulsa el enlace al siguiente episodio. La lista de episodios viene incluida en la extensión.

## Uso de datos
No marcar ninguna categoría: la extensión no recopila ni transmite datos del usuario.
