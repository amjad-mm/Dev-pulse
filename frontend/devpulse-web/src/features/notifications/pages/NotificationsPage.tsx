import { PageHeader } from '@/shared/components/PageHeader';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { Card } from '@/shared/ui/Card';

export function NotificationsPage() {
  useDocumentTitle('Notifications');

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="In-app alerts for discussions, Arena results, community activity, and approvals."
      />
      <Card
        title="Module Foundation Ready"
        description="Real-time or polled notifications feed and read-state management will live here."
      />
    </div>
  );
}
