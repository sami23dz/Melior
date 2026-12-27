registerSource(Engines.madara({
  id: 'hizomanga', name: 'Hizo Manga', lang: 'ar', version: 1,
  baseUrl: 'https://hizomanga.net',
  filterNonManga: false, mangaSub: 'serie', dTitle: 'div.manga-title > h2', dDesc: '.manga-excerpt .excerpt-content', dStatus: '.manga-status'
}));
