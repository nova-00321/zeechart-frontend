import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import Input from '../../../shared/ui/components/Input';
import { useAppStore } from '../../../shared/store/app-store';
import {
  emailError,
  NAME_MAX,
  nameError,
  newPasswordError,
  PASSWORD_MAX,
  PASSWORD_MIN,
} from '../lib/auth-rules';
import { AuthLayout, FormError } from './AuthLayout';
import PasswordField from './PasswordField';
import { returnPath } from '../lib/return-path';

// Creating an account: name, email, and the password twice. Mistakes show as on the sign-in page
// (once sent, then while typing). An email the server says is taken is marked on that field until
// it is changed; any other refusal shows above the fields. The new account is signed in at once and
// goes on where the person was going (returnPath), or to the board.

export default function SignUp() {
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  // Mistakes show once the form was sent, and then follow the typing.
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  // The email the server said is taken (shown on the field until it is changed).
  const [takenEmail, setTakenEmail] = useState<string | null>(null);
  const signUp = useAppStore((state) => state.signUp);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  const errors = {
    name: nameError(name),
    email:
      emailError(email) ??
      (takenEmail !== null && email.trim().toLowerCase() === takenEmail
        ? 'An account with this email already exists.'
        : undefined),
    password: newPasswordError(password),
    confirm: confirm === password ? undefined : 'The passwords do not match.',
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setTried(true);
    setRefused(null);
    const first = (['name', 'email', 'password', 'confirm'] as const).find((key) => errors[key]);
    if (first) {
      const fields = { name: nameRef, email: emailRef, password: passwordRef, confirm: confirmRef };
      return fields[first].current?.focus();
    }
    setBusy(true);
    const result = await signUp({
      name: name.trim(),
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (result) {
      if (result.emailTaken) {
        setTakenEmail(email.trim().toLowerCase());
        emailRef.current?.focus();
      } else {
        setRefused(result.message);
      }
      return;
    }
    void navigate(returnPath(location.state), { replace: true });
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Plan projects on a timeline, together."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/signin" state={location.state} className="font-medium text-accent-strong">
            Sign in
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
        <Input
          ref={nameRef}
          label="Name"
          autoComplete="name"
          autoFocus
          maxLength={NAME_MAX}
          value={name}
          error={tried ? errors.name : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        <Input
          ref={emailRef}
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          // A taken email shows at once (the server said so), the rest after sending.
          error={tried || takenEmail !== null ? errors.email : undefined}
          onChange={(event) => setEmail(event.target.value)}
        />
        <PasswordField
          ref={passwordRef}
          label="Password"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX}
          hint={`At least ${PASSWORD_MIN} characters.`}
          value={password}
          error={tried ? errors.password : undefined}
          onChange={(event) => setPassword(event.target.value)}
        />
        <PasswordField
          ref={confirmRef}
          label="Confirm password"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX}
          value={confirm}
          error={tried ? errors.confirm : undefined}
          onChange={(event) => setConfirm(event.target.value)}
        />
        <FormError message={refused} />
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Creating your account…' : 'Create account'}
        </button>
      </form>
    </AuthLayout>
  );
}
