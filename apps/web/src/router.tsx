import { createBrowserRouter, Navigate } from 'react-router';
import { WeddingPage } from './features/public-site/WeddingPage';
import { NotFoundPage, RouteErrorPage } from './pages/StatusPages';

/** Until the agency landing page exists (later phase), the root shows the demo wedding. */
const DEMO_SLUG = 'angelina-brad';

export const router = createBrowserRouter([
  {
    errorElement: <RouteErrorPage />,
    children: [
      { path: '/', element: <Navigate to={`/w/${DEMO_SLUG}`} replace /> },
      // `/rsvp` is the invite-link form: /w/:slug/rsvp?code=ABCD-2345
      { path: '/w/:slug', element: <WeddingPage /> },
      { path: '/w/:slug/rsvp', element: <WeddingPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
