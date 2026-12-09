import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { RepositoriesProvider } from '@/application/RepositoriesContext';
import { SessionProvider } from '@/application/SessionContext';
import { repositories } from '@/infrastructure/container';
import { AppLayout } from '@/ui/layout/AppLayout';
import { RequireAuth } from '@/ui/layout/RequireAuth';
import { LandingPage } from '@/ui/pages/LandingPage';
import { BoardPage } from '@/ui/pages/BoardPage';
import { PostDetailPage } from '@/ui/pages/PostDetailPage';
import { PublishPage } from '@/ui/pages/PublishPage';
import { MySessionsPage } from '@/ui/pages/MySessionsPage';
import { ProfilePage } from '@/ui/pages/ProfilePage';
import { AdminPage } from '@/ui/pages/AdminPage';
import { LoginPage, RegisterPage } from '@/ui/pages/AuthPages';
import { NotFoundPage } from '@/ui/pages/NotFoundPage';
import { TutorsPage } from '@/ui/pages/TutorsPage';
import { TutorProfilePage } from '@/ui/pages/TutorProfilePage';

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <LandingPage /> },
      { path: '/cartelera', element: <BoardPage /> },
      { path: '/publicaciones/:id', element: <PostDetailPage /> },
      { path: '/tutores', element: <TutorsPage /> },
      { path: '/tutores/:id', element: <TutorProfilePage /> },
      { path: '/publicar', element: <RequireAuth><PublishPage /></RequireAuth> },
      { path: '/mis-tutorias', element: <RequireAuth><MySessionsPage /></RequireAuth> },
      { path: '/perfil', element: <RequireAuth><ProfilePage /></RequireAuth> },
      { path: '/admin', element: <RequireAuth><AdminPage /></RequireAuth> },
      { path: '/ingresar', element: <LoginPage /> },
      { path: '/registro', element: <RegisterPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
], {
  // Permite servir la app bajo una subruta (GitHub Pages: /Inteligencia-Humana/).
  basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/',
});

export function App() {
  return (
    <RepositoriesProvider value={repositories}>
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>
    </RepositoriesProvider>
  );
}
