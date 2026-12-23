import ForgotForm from '../ForgotForm';
import { requestReset, resetPassword } from '../actions';
export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return <ForgotForm requestReset={requestReset} resetPassword={resetPassword} setup={sp?.setup === '1'} />;
}
