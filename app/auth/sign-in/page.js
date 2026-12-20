import AuthForm from '../AuthForm';
import { signIn } from '../actions';
export default function Page() { return <AuthForm mode="in" action={signIn} />; }
