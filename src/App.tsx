import { useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { WifiOff } from 'lucide-react';
import { AccountSelectionScreen } from './components/auth/AccountSelectionScreen';
import { AuthScreen } from './components/auth/AuthScreen';
import { OnboardingCarousel } from './components/auth/OnboardingCarousel';
import { SplashScreen } from './components/auth/SplashScreen';
import { WelcomeScreen } from './components/auth/WelcomeScreen';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { CustomerWorkspace } from './components/customer/CustomerWorkspace';
import { JoinRiderScreen } from './components/rider/JoinRiderScreen';
import { RiderWorkspace } from './components/rider/RiderWorkspace';
import { AuthProvider, useAuth } from './context/AuthContext';
import { I18nProvider, useI18n } from './context/I18nContext';
import { useOnlineStatus } from './hooks/useOnlineStatus';

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '';

type UnauthStage = 'splash' | 'onboarding' | 'welcome' | 'select_role' | 'login' | 'register';

function AppRouter() {
  const { authReady, user, needsEmailVerification, activeMode, isApprovedRider } = useAuth();
  const [joinRiderOpen, setJoinRiderOpen] = useState(false);
  const [unauthStage, setUnauthStage] = useState<UnauthStage>('splash');

  const markOnboardingSeen = () => {
    try {
      localStorage.setItem('pice_onboarding_done', 'true');
    } catch {
      // Ignore storage error
    }
  };

  useEffect(() => {
    if (!authReady || unauthStage !== 'splash') return;
    const timer = window.setTimeout(() => {
      try {
        const seen = localStorage.getItem('pice_onboarding_done') === 'true';
        setUnauthStage(seen ? 'welcome' : 'onboarding');
      } catch {
        setUnauthStage('welcome');
      }
    }, 1050);
    return () => window.clearTimeout(timer);
  }, [authReady, unauthStage]);

  if (!authReady || (!user && unauthStage === 'splash')) {
    return (
      <SplashScreen
        onContinue={() => {
          if (!authReady) return;
          try {
            const seen = localStorage.getItem('pice_onboarding_done') === 'true';
            setUnauthStage(seen ? 'welcome' : 'onboarding');
          } catch {
            setUnauthStage('welcome');
          }
        }}
      />
    );
  }

  if (joinRiderOpen) {
    return <JoinRiderScreen onBack={() => setJoinRiderOpen(false)} />;
  }

  if (!user || needsEmailVerification) {
    if (!user && unauthStage === 'onboarding') {
      return (
        <OnboardingCarousel
          onComplete={() => {
            markOnboardingSeen();
            setUnauthStage('welcome');
          }}
          onSkip={() => {
            markOnboardingSeen();
            setUnauthStage('welcome');
          }}
        />
      );
    }

    if (!user && unauthStage === 'welcome') {
      return (
        <WelcomeScreen
          onGetStarted={() => setUnauthStage('select_role')}
          onJoinRider={() => setJoinRiderOpen(true)}
          onLoginDirectly={() => setUnauthStage('login')}
          onOpenOnboarding={() => setUnauthStage('onboarding')}
        />
      );
    }

    if (!user && unauthStage === 'select_role') {
      return (
        <AccountSelectionScreen
          onBack={() => setUnauthStage('welcome')}
          onSelectCustomer={() => setUnauthStage('register')}
          onSelectJoinRider={() => setJoinRiderOpen(true)}
          onGoToLogin={() => setUnauthStage('login')}
        />
      );
    }

    return (
      <AuthScreen
        initialMode={unauthStage === 'register' ? 'register' : 'login'}
        onBack={() => setUnauthStage('welcome')}
        onOpenJoinRider={() => setJoinRiderOpen(true)}
      />
    );
  }

  if (activeMode === 'rider' && isApprovedRider) {
    return <RiderWorkspace />;
  }

  return <CustomerWorkspace onOpenJoinRider={() => setJoinRiderOpen(true)} />;
}

function AppShell() {
  const isOnline = useOnlineStatus();
  const { t } = useI18n();
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const content = (
    <>
      {!isOnline && (
        <div className="bg-[#171717] text-white px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 sticky top-0 z-50">
          <WifiOff className="w-4 h-4 text-[#FF8A24] shrink-0" />
          <span>{t('offlineNotice')}</span>
        </div>
      )}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. Zone-based delivery fees remain active; visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for details.
          </span>
        </div>
      )}
      <AppRouter />
    </>
  );

  return GOOGLE_MAPS_API_KEY ? (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      libraries={['places', 'routes', 'marker']}
      language="en"
      region="BD"
    >
      {content}
    </APIProvider>
  ) : (
    content
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}
