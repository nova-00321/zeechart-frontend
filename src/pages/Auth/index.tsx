import { useAppStore } from '../../store/auth-store';

const Auth = () => {
  return (
    <div>
      <h1>Auth</h1>
      <button
        className="h-control-lg cursor-pointer rounded-full bg-accent px-4 text-control font-semibold text-on-accent shadow-accent transition-[background-color,box-shadow] duration-150 hover:bg-accent-strong hover:shadow-accent-hover active:shadow-accent"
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
