import { redirect } from 'next/navigation';
// Accounts are invite-only: an admin adds you on the Team page, then you set your password here.
export default function Page() { redirect('/auth/forgot-password?setup=1'); }
