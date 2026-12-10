'use client';

import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { UnifiedAuthFlow } from '@/components/auth/UnifiedAuthFlow';

export default function LoginPage() {
  return (
    <div className="account-shell">

      <Suspense
        fallback={
          <div className="account-panel text-center text-sm text-muted-foreground">
            <Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin text-primary" />
            Loading authentication...
          </div>
        }
      >
        <UnifiedAuthFlow defaultMode="login" />
      </Suspense>
    </div>
  );
}
