import { PageHeader } from '@/shared/components/PageHeader';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { Card } from '@/shared/ui/Card';

export function AdminPage() {
  useDocumentTitle('Admin Panel');

  return (
    <div>
      <PageHeader
        title="Admin Panel"
        subtitle="Student management, question approval, moderation, announcements, and Arena."
      />
      <Card
        title="Module Foundation Ready"
        description="Moderation queues, question approvals, and cohort announcements will be managed here."
      />
    </div>
  );
}
