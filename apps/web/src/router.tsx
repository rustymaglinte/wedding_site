import { createBrowserRouter, Navigate } from 'react-router';
import { runtimeConfig } from './lib/runtime-config';
import { WeddingPage } from './features/public-site/WeddingPage';
import { LoadingPage, NotFoundPage, RouteErrorPage } from './pages/StatusPages';

/** Until the agency landing page exists, the root shows the demo wedding. */
const DEMO_SLUG = 'angelina-brad';

// Admin, sign-in and dashboard code is split out so wedding guests never download it.
const admin = () => import('./features/admin/routes');
const auth = () => import('./features/auth/LoginPage');
const dashboard = () => import('./features/dashboard/routes');

export const router = createBrowserRouter([
  {
    errorElement: <RouteErrorPage />,
    hydrateFallbackElement: <LoadingPage />,
    children: [
      // On a couple's own domain the site lives at "/" (and "/rsvp" for invite links).
      {
        path: '/',
        element: runtimeConfig.siteSlug ? (
          <WeddingPage slug={runtimeConfig.siteSlug} />
        ) : (
          <Navigate to={`/w/${DEMO_SLUG}`} replace />
        ),
      },
      ...(runtimeConfig.siteSlug
        ? [{ path: '/rsvp', element: <WeddingPage slug={runtimeConfig.siteSlug} /> }]
        : []),
      // `/rsvp` is the invite-link form: /w/:slug/rsvp?code=ABCD-2345
      { path: '/w/:slug', element: <WeddingPage /> },
      { path: '/w/:slug/rsvp', element: <WeddingPage /> },

      { path: '/login', lazy: async () => ({ Component: (await auth()).LoginPage }) },
      {
        path: '/login/check-email',
        lazy: async () => ({ Component: (await auth()).CheckEmailPage }),
      },
      {
        path: '/dashboard',
        lazy: async () => ({ Component: (await dashboard()).RequireUser }),
        children: [
          { index: true, lazy: async () => ({ Component: (await dashboard()).DashboardHome }) },
          {
            path: ':weddingId',
            lazy: async () => ({ Component: (await dashboard()).DashboardLayout }),
            children: [
              { index: true, lazy: async () => ({ Component: (await dashboard()).RepliesPage }) },
              {
                path: 'messages',
                lazy: async () => ({ Component: (await dashboard()).MessagesPage }),
              },
              {
                path: 'settings',
                lazy: async () => ({ Component: (await dashboard()).SettingsPage }),
              },
            ],
          },
          // Printable code cards for the couple (same sheet as the admin's).
          {
            path: ':weddingId/print',
            lazy: async () => ({ Component: (await dashboard()).PrintCardsPage }),
          },
        ],
      },
      {
        path: '/admin',
        lazy: async () => ({ Component: (await admin()).RequireStaff }),
        children: [
          {
            lazy: async () => ({ Component: (await admin()).AdminLayout }),
            children: [
              { index: true, lazy: async () => ({ Component: (await admin()).WeddingsPage }) },
              { path: 'team', lazy: async () => ({ Component: (await admin()).TeamPage }) },
              {
                path: 'weddings/:weddingId',
                lazy: async () => ({ Component: (await admin()).WeddingLayout }),
                children: [
                  { index: true, lazy: async () => ({ Component: (await admin()).GuestsPage }) },
                  {
                    path: 'details',
                    lazy: async () => ({ Component: (await admin()).WeddingDetailsPage }),
                  },
                  {
                    path: 'content',
                    lazy: async () => ({ Component: (await admin()).ContentPage }),
                  },
                  { path: 'photos', lazy: async () => ({ Component: (await admin()).PhotosPage }) },
                  { path: 'theme', lazy: async () => ({ Component: (await admin()).ThemePage }) },
                  { path: 'access', lazy: async () => ({ Component: (await admin()).AccessPage }) },
                ],
              },
            ],
          },
          // Printable sheet: no admin chrome.
          {
            path: 'weddings/:weddingId/print',
            lazy: async () => ({ Component: (await admin()).PrintCardsPage }),
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
