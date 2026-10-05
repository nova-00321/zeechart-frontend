import { useAppStore } from '../../store/auth-store';

const Auth = () => {
  return (
    <div>
      <h1>Auth</h1>
      <button
        className="bg-red-600"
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
