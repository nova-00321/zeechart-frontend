// The public face of features/auth: what the rest of the app uses from it. Anything
// else in this folder is internal; other features import from here, never from the files.
// Loaded with the barrel: it signs out when any API call says the session has ended.
import './session';
export { signedOutByChoice, type AuthSlice } from './auth-slice';
export { AuthLayout, FormError } from './AuthLayout';
export { returnPath } from './return-path';
export { default as SignIn } from './SignIn';
export { default as SignUp } from './SignUp';
export { default as UserMenu } from './UserMenu';
