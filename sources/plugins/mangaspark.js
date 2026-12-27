registerSource(Engines.madara({
  id: 'mangaspark', name: 'MangaSpark', lang: 'ar', version: 1,
  baseUrl: 'https://sparkmanga.net',
  chapterMode: 'manga-ajax',
  pageSel: 'div.wp-manga-chapter-img img, div.reading-content img'
}));
