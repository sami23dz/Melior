registerSource(Engines.themesia({
  id: 'kenmanga', name: 'Area Manga (Ken)', lang: 'ar', version: 1,
  baseUrl: 'https://ar.kenmanga.com',
  card: '.listupd .manga-card-v', dTitle: '.manga-title-large', dCover: '.manga-poster img', dDesc: 'div.story-text', dGenre: 'div.filter-tags a',
  chapter: '#chapters-list-container .ch-item', chapterName: '.chap-num', chapterDate: '.chap-date', securePages: true
}));
