registerSource(Engines.madara({
  id: 'toonily', name: 'Toonily', lang: 'en', version: 1,
  nsfw: true,
  baseUrl: 'https://toonily.com',
  mangaSub: 'webtoon',
  chapterMode: 'manga-ajax',
  filterNonManga: false,
  pageSel: 'div.page-break img, .reading-content img'
}));
