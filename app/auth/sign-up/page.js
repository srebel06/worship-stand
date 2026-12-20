import AuthForm from '../AuthForm';
import { signUp } from '../actions';
export default function Page() { return <AuthForm mode="up" action={signUp} />; }
