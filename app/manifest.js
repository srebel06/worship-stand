export default function manifest() {
  return {
    name: 'Worship Stand',
    short_name: 'Stand',
    description: 'Chord charts, PDFs and setlists for the worship team',
    start_url: '/',
    display: 'standalone',
    background_color: '#0f1217',
    theme_color: '#0f1217',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
