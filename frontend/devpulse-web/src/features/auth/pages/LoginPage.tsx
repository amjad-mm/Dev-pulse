import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';

export function LoginPage() {
  useDocumentTitle('Sign In');

  return (
    <Card
      title="Sign in to DevPulse"
      description="Authentication flow will be implemented in Phase 2."
    >
      <div className="space-y-3 text-sm text-slate-300">
        <p>Planned capabilities: JWT login, registration, and role-based session handling.</p>
        <Button className="w-full" disabled>
          Sign In (Phase 2)
        </Button>
      </div>
    </Card>
  );
}
