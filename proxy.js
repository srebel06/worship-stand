import { auth } from '@/lib/auth/server';

export default auth.middleware({ loginUrl: '/auth/sign-in' });

export const config = {
  // Everything except sign-in pages, the auth API, Next internals and static files.
  matcher: ['/((?!auth|api|apple-icon|words|_next|favicon|sw\\.js|pdf\\.worker|pdfjs|icon|manifest).*)'],
};
