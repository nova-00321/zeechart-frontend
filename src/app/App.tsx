import { RouterProvider } from 'react-router';
import Toaster from '../shared/ui/Toaster';
import { router } from './router';

function App() {
  return (
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>
  );
}

export default App;
