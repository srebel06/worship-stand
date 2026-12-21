import { getAuth } from '@/lib/auth/server';

export const dynamic = 'force-dynamic';

const call = (method) => (req, ctx) => getAuth().handler()[method](req, ctx);
export const GET = call('GET');
export const POST = call('POST');
export const PUT = call('PUT');
export const PATCH = call('PATCH');
export const DELETE = call('DELETE');
