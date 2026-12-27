registerSource(Engines.themesia({
  id: 'lavascans', name: 'Lava Scans', lang: 'ar', version: 1,
  baseUrl: 'https://lavascans.com',
  card: '.listupd .manga-card-v', dTitle: '.lh-title', dCover: '.lh-poster img', dDesc: '#manga-story', dGenre: '.lh-genres a', dStatus: '.status-badge-lux',
  chapter: '#chapters-list-container .ch-item', chapterName: '.ch-num', chapterDate: '.ch-date', locked: '.locked'
}));
