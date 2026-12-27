registerSource(Engines.madara({
  id: 'manga3asq', name: '3asq (عسق)', lang: 'ar', version: 1,
  baseUrl: 'https://3asq.online',
  listMode: 'archive', chapterMode: 'manga-ajax-paginated',
  chapterDate: 'span.chapter-release-date .timediff',
  urlSel: 'div.post-title a:not([target])'
}));
