import React, { Suspense, lazy } from 'react';
// HashRouter keeps routes working on GitHub Pages, which serves the app from a
// sub-path and has no fallback for deep links (refreshing /flipper would 404).
import { HashRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import Layout from './components/Layout';
import ErrorBoundary from './components/ErrorBoundary';
import HomePage from './pages/HomePage';

// Each tool loads on first visit to keep the initial bundle small
const GEFlipperPage = lazy(() => import('./pages/GEFlipperPage'));
const HighAlchemyPage = lazy(() => import('./pages/HighAlchemyPage'));
const SkillAnalyzerPage = lazy(() => import('./pages/SkillAnalyzerPage'));
const BestInSlotPage = lazy(() => import('./pages/BestInSlotPage'));
const AchievementDiariesPage = lazy(() => import('./pages/AchievementDiariesPage'));

const PageLoader = () => (
  <div className="flex justify-center py-20">
    <Loader2 className="w-10 h-10 text-osrs-gold animate-spin" />
  </div>
);

// Navigating to another page clears a crashed page's error
const RouteErrorBoundary: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  return <ErrorBoundary resetKey={location.pathname}>{children}</ErrorBoundary>;
};

const App: React.FC = () => {
  return (
    <Router>
      <Layout>
        <RouteErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/flipper" element={<GEFlipperPage />} />
            <Route path="/alchemy" element={<HighAlchemyPage />} />
            <Route path="/skills" element={<SkillAnalyzerPage />} />
            <Route path="/bis" element={<BestInSlotPage />} />
            <Route path="/diaries" element={<AchievementDiariesPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        </RouteErrorBoundary>
      </Layout>
    </Router>
  );
};

export default App;
