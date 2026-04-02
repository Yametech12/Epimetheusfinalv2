import { BrowserRouter as Router } from 'react-router-dom';
import { ReactLenis } from 'lenis/react';
import ScrollToTop from './components/ScrollToTop';
import ErrorBoundary from './components/ErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import AnimatedRoutes from './components/AnimatedRoutes';

export default function App() {
  // Disable Lenis on touch devices to prevent conflicts with native mobile scrolling
  const isTouchDevice = typeof window !== 'undefined' && 
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);

  const content = (
    <ErrorBoundary>
      <AuthProvider>
        <Router basename="/">
          <ScrollToTop />
          <AnimatedRoutes />
        </Router>
      </AuthProvider>
    </ErrorBoundary>
  );

  if (isTouchDevice) {
    return content;
  }

  return (
    <ReactLenis 
      root 
      options={{ 
        lerp: 0.12, 
        duration: 1.0, 
        smoothWheel: true
      }}
    >
      {content}
    </ReactLenis>
  );
}
