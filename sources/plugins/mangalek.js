registerSource(Engines.madara({
  id: 'mangalek', name: 'مانجا ليك (Mangalek)', lang: 'ar', version: 1,
  baseUrl: 'https://mangaleknet.com',
  retired: ['https://mangalik.net'],
  mirrors: ['https://mangaleknet.com', 'https://lekmanga.online', 'https://like-manga.net', 'https://lekmanga.site', 'https://manga-leko.site'],
  filterNonManga: false, chapterMode: 'manga-ajax'
}));
