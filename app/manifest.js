export default function manifest() {
  return {
    name: 'Worship Stand',
    short_name: 'Stand',
    description: 'Chord charts, PDFs and setlists for the worship team',
    start_url: '/',
    display: 'standalone',
    background_color: '#0f1217',
    theme_color: '#0f1217',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
  };
}
