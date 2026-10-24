// The public face of auth: what the rest of the app uses from it. Anything
// else in this folder is internal; other features import from here, never from the files.
// Loaded with the barrel: it signs out when any API call says the session has ended.
import './lib/session';
export { signedOutByChoice, type AuthSlice } from './auth-slice';
export { AuthLayout, FormError } from './components/AuthLayout';
export { returnPath } from './lib/return-path';
export { default as SignIn } from './components/SignIn';
export { default as SignUp } from './components/SignUp';
export { default as UserMenu } from './components/UserMenu';
