import ForgotForm from '../ForgotForm';
import { requestReset, resetPassword } from '../actions';
export default function Page() { return <ForgotForm requestReset={requestReset} resetPassword={resetPassword} />; }
