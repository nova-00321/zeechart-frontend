import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import Input from '../../../shared/ui/components/Input';
import { useAppStore } from '../../../shared/store/app-store';
import { emailError } from '../lib/auth-rules';
import { AuthLayout, FormError } from './AuthLayout';
import PasswordField from './PasswordField';
import { returnPath } from '../lib/return-path';

// The sign-in page: email and password. A mistake in a field shows once the form was sent, then
// follows the typing; the server's refusal (a wrong email or password, one message for both) shows
// above the fields with the password selected to type again. Signed in, it goes back where the
// person was going before they had to sign in (returnPath), or to the board.

export default function SignIn() {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // Mistakes show once the form was sent, and then follow the typing.
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const signIn = useAppStore((state) => state.signIn);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const errors = {
    email: emailError(email),
    password: password ? undefined : 'Enter your password.',
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setTried(true);
    setRefused(null);
    if (errors.email) return emailRef.current?.focus();
    if (errors.password) return passwordRef.current?.focus();
    setBusy(true);
    const message = await signIn({ email: email.trim(), password });
    setBusy(false);
    if (message) {
      setRefused(message);
      passwordRef.current?.select();
      return;
    }
    void navigate(returnPath(location.state), { replace: true });
  };

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Welcome back. Sign in to see your projects."
      footer={
        <>
          New to ZeeChart?{' '}
          <Link to="/signup" state={location.state} className="font-medium text-accent-strong">
            Create an account
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
        <Input
          ref={emailRef}
          label="Email"
          type="email"
          autoComplete="email"
          autoFocus
          value={email}
          error={tried ? errors.email : undefined}
          onChange={(event) => setEmail(event.target.value)}
        />
        <PasswordField
          ref={passwordRef}
          label="Password"
          autoComplete="current-password"
          value={password}
          error={tried ? errors.password : undefined}
          onChange={(event) => setPassword(event.target.value)}
        />
        <FormError message={refused} />
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthLayout>
  );
}
