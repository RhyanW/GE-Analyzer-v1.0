import React, { Suspense, lazy } from 'react';
// HashRouter keeps routes working on GitHub Pages, which serves the app from a
// sub-path and has no fallback for deep links (refreshing /flipper would 404).
import { HashRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import Layout from './components/Layout';
import ErrorBoundary from './components/ErrorBoundary';
import HomePage from './pages/HomePage';
import { PlayerProvider } from './context/PlayerContext';

// Each tool loads on first visit to keep the initial bundle small
const GEFlipperPage = lazy(() => import('./pages/GEFlipperPage'));
const HighAlchemyPage = lazy(() => import('./pages/HighAlchemyPage'));
const SkillAnalyzerPage = lazy(() => import('./pages/SkillAnalyzerPage'));
const BestInSlotPage = lazy(() => import('./pages/BestInSlotPage'));
const AchievementDiariesPage = lazy(() => import('./pages/AchievementDiariesPage'));
const InvestmentPage = lazy(() => import('./pages/InvestmentPage'));
const MarketMoversPage = lazy(() => import('./pages/MarketMoversPage'));
const ProfitLossPage = lazy(() => import('./pages/ProfitLossPage'));
const XpTrackerPage = lazy(() => import('./pages/XpTrackerPage'));
const BossTrackerPage = lazy(() => import('./pages/BossTrackerPage'));
const QuestHelperPage = lazy(() => import('./pages/QuestHelperPage'));
const GoalPlannerPage = lazy(() => import('./pages/GoalPlannerPage'));
const DpsCalculatorPage = lazy(() => import('./pages/DpsCalculatorPage'));
const BossLootPage = lazy(() => import('./pages/BossLootPage'));
const DataPage = lazy(() => import('./pages/DataPage'));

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
      <PlayerProvider>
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
            <Route path="/investments" element={<InvestmentPage />} />
            <Route path="/movers" element={<MarketMoversPage />} />
            <Route path="/ledger" element={<ProfitLossPage />} />
            <Route path="/xp" element={<XpTrackerPage />} />
            <Route path="/bosses" element={<BossTrackerPage />} />
            <Route path="/quests" element={<QuestHelperPage />} />
            <Route path="/goals" element={<GoalPlannerPage />} />
            <Route path="/dps" element={<DpsCalculatorPage />} />
            <Route path="/loot" element={<BossLootPage />} />
            <Route path="/data" element={<DataPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        </RouteErrorBoundary>
      </Layout>
      </PlayerProvider>
    </Router>
  );
};

export default App;
