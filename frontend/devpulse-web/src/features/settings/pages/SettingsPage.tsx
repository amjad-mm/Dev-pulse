import { useCallback } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { SettingsModal } from '../components/SettingsModal';
import type { LearningHubSettingsSectionId } from '../lib/settings-service';
import type { SettingsLocationState } from '../types';

const SECTION_IDS: LearningHubSettingsSectionId[] = [
  'appearance',
  'arena',
  'learning-hub',
  'ai-engine',
  'notifications',
  'privacy',
  'security',
];

function isSectionId(
  value: string | undefined,
): value is LearningHubSettingsSectionId {
  return (
    Boolean(value) &&
    SECTION_IDS.includes(value as LearningHubSettingsSectionId)
  );
}

/**
 * Route host for the floating settings modal. When opened from the app the
 * current page is kept as the background; direct links still open the modal
 * over the workspace shell.
 */
export function SettingsPage() {
  useDocumentTitle('Settings');
  const { section } = useParams<{ section: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? null) as SettingsLocationState | null;
  const backgroundLocation = state?.backgroundLocation;

  const close = useCallback(() => {
    if (backgroundLocation) {
      navigate(
        `${backgroundLocation.pathname}${backgroundLocation.search}${backgroundLocation.hash}`,
        { replace: true },
      );
      return;
    }
    navigate('/dashboard', { replace: true });
  }, [backgroundLocation, navigate]);

  const changeTab = useCallback(
    (tab: LearningHubSettingsSectionId) => {
      navigate(`/settings/${tab}`, {
        replace: true,
        state: backgroundLocation ? { backgroundLocation } : undefined,
      });
    },
    [backgroundLocation, navigate],
  );

  const goToProfile = useCallback(
    (target: 'profile' | 'profile-career') => {
      navigate(target === 'profile' ? '/profile' : '/profile?tab=career');
    },
    [navigate],
  );

  if (!isSectionId(section)) {
    return (
      <Navigate
        to="/settings/appearance"
        replace
        state={location.state ?? undefined}
      />
    );
  }

  return (
    <SettingsModal
      open
      activeTab={section}
      onTabChange={changeTab}
      onClose={close}
      onNavigate={goToProfile}
    />
  );
}
