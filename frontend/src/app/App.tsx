import { useState } from 'react';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { MotionProvider } from '../motion';
import { EngineProvider } from './EngineProvider';
import { routes } from './routes';

export function App() {
  const [router] = useState(() =>
    createBrowserRouter(routes, { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' }),
  );
  return (
    <MotionProvider>
      <EngineProvider>
        <RouterProvider router={router} />
      </EngineProvider>
    </MotionProvider>
  );
}
