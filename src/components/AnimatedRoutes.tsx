import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import Layout from './Layout';
import LoadingScreen from './LoadingScreen';
import ErrorBoundary from './ErrorBoundary';

// Lazy load all pages
const HomePage = lazy(() => import('../pages/HomePage'));
const EncyclopediaPage = lazy(() => import('../pages/EncyclopediaPage'));
const GuidePage = lazy(() => import('../pages/GuidePage'));
const CalibrationPage = lazy(() => import('../pages/CalibrationPage'));
const FieldGuidePage = lazy(() => import('../pages/FieldGuidePage'));
const ComparePage = lazy(() => import('../pages/ComparePage'));
const GlossaryPage = lazy(() => import('../pages/GlossaryPage'));
const QuickReferencePage = lazy(() => import('../pages/QuickReferencePage'));
const ProfilesPage = lazy(() => import('../pages/ProfilesPage'));
const AssessmentPage = lazy(() => import('../pages/AssessmentPage'));
const AssessmentResultPage = lazy(() => import('../pages/AssessmentResultPage'));
const ProfilerPage = lazy(() => import('../pages/ProfilerPage'));
const QuizPage = lazy(() => import('../pages/QuizPage'));
const FavoritesPage = lazy(() => import('../pages/FavoritesPage'));
const DossiersPage = lazy(() => import('../pages/DossiersPage'));
const DecryptorPage = lazy(() => import('../pages/DecryptorPage'));
const SimulationPage = lazy(() => import('../pages/SimulationPage'));
const InsightsPage = lazy(() => import('../pages/InsightsPage'));
const TestsDatabasePage = lazy(() => import('../pages/TestsDatabasePage'));
const AdminDashboard = lazy(() => import('../pages/AdminDashboard'));
const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const WingmanPage = lazy(() => import('../pages/WingmanPage'));
const TasksPage = lazy(() => import('../pages/TasksPage'));
const LoginPage = lazy(() => import('../pages/LoginPage'));

const pageVariants = {
  initial: { opacity: 0, y: 10, scale: 0.995 },
  in: { opacity: 1, y: 0, scale: 1 },
  out: { opacity: 0, y: -10, scale: 0.995 }
};

const pageTransition = {
  type: 'spring' as const,
  stiffness: 400,
  damping: 35,
  mass: 0.8
};

function PageWrapper({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial="initial"
      animate="in"
      exit="out"
      variants={pageVariants}
      transition={pageTransition}
      className="w-full h-full"
    >
      {children}
    </motion.div>
  );
}

export default function AnimatedRoutes() {
  const location = useLocation();
  const { user, loading } = useAuth();

  const isLoginPage = location.pathname === '/login';

  if (loading) {
    return <LoadingScreen />;
  }

  // Global Auth Gate: Redirect to login if not authenticated
  if (!user && !isLoginPage) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Redirect to home if already authenticated and trying to access login
  if (user && isLoginPage) {
    return <Navigate to="/" replace />;
  }

  return (
    <Layout hideNav={isLoginPage} hideFooter={isLoginPage}>
      <AnimatePresence mode="wait">
        <ErrorBoundary>
          <Suspense fallback={<LoadingScreen />}>
            <Routes location={location} key={location.pathname}>
              <Route path="/" element={<PageWrapper><HomePage /></PageWrapper>} />
              <Route path="/dashboard" element={<PageWrapper><DashboardPage /></PageWrapper>} />
              <Route path="/wingman" element={<PageWrapper><WingmanPage /></PageWrapper>} />
              <Route path="/profiles" element={<PageWrapper><ProfilesPage /></PageWrapper>} />
              <Route path="/encyclopedia" element={<PageWrapper><EncyclopediaPage /></PageWrapper>} />
              <Route path="/guide" element={<PageWrapper><GuidePage /></PageWrapper>} />
              <Route path="/calibration" element={<PageWrapper><CalibrationPage /></PageWrapper>} />
              <Route path="/field-guide" element={<PageWrapper><FieldGuidePage /></PageWrapper>} />
              <Route path="/compare" element={<PageWrapper><ComparePage /></PageWrapper>} />
              <Route path="/glossary" element={<PageWrapper><GlossaryPage /></PageWrapper>} />
              <Route path="/quick-reference" element={<PageWrapper><QuickReferencePage /></PageWrapper>} />
              <Route path="/assessment" element={<PageWrapper><AssessmentPage /></PageWrapper>} />
              <Route path="/assessment-result" element={<PageWrapper><AssessmentResultPage /></PageWrapper>} />
              <Route path="/admin" element={<PageWrapper><AdminDashboard /></PageWrapper>} />
              <Route path="/profiler" element={<PageWrapper><ProfilerPage /></PageWrapper>} />
              <Route path="/quiz" element={<PageWrapper><QuizPage /></PageWrapper>} />
              <Route path="/favorites" element={<PageWrapper><FavoritesPage /></PageWrapper>} />
              <Route path="/dossiers" element={<PageWrapper><DossiersPage /></PageWrapper>} />
              <Route path="/tasks" element={<PageWrapper><TasksPage /></PageWrapper>} />
              <Route path="/decryptor" element={<PageWrapper><DecryptorPage /></PageWrapper>} />
              <Route path="/simulation" element={<PageWrapper><SimulationPage /></PageWrapper>} />
              <Route path="/insights" element={<PageWrapper><InsightsPage /></PageWrapper>} />
              <Route path="/tests" element={<PageWrapper><TestsDatabasePage /></PageWrapper>} />
              <Route path="/login" element={<PageWrapper><LoginPage /></PageWrapper>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </AnimatePresence>
    </Layout>
  );
}
