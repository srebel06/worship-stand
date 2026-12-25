import './globals.css';

export const metadata = {
  title: 'Worship Stand',
  description: 'Chord charts, PDFs and setlists for the worship team',
  appleWebApp: { capable: true, title: 'Worship Stand', statusBarStyle: 'black-translucent' },
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0f1217' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apply the saved Light/Dark/Auto choice before the page paints, so there's no flash. */}
        <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('ws-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}" }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,600&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
