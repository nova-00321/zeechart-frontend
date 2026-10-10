import { useEffect } from 'react';
import { RouterProvider } from 'react-router';
import Toaster from '../components/ui/Toaster';
import { router } from './router';
import { restoreSession } from '../features/auth';

function App() {
  // A stored sign-in is checked with the server once, on start.
  useEffect(() => {
    void restoreSession();
  }, []);

  return (
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>
  );
}

export default App;
