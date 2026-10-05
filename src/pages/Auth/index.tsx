import { useAppStore } from '../../store/auth-store';

const Auth = () => {
  return (
    <div>
      <h1>Auth</h1>
      <button
        type="button"
        className="btn btn-primary btn-lg btn-pill"
        onClick={() =>
          useAppStore
            .getState()
            .signIn({ id: '1', name: 'John Doe', email: 'john.doe@example.com' })
        }
      >
        Sign In
      </button>
    </div>
  );
};

export default Auth;
