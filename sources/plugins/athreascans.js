registerSource(Engines.themesia({
  id: 'athreascans', name: 'Athrea Scans', lang: 'en', version: 1,
  baseUrl: 'https://athreascans.com',
  card: '.listupd .bsx, .listupd .manga-card-v', locked: '[data-athlc-amount]', dStatus: '.asv-status'
}));
