import type { ReactNode } from 'react';
import { TrialWelcome } from './TrialWelcome';

export default function TrialLayout({ children }: { children: ReactNode }) {
  return <TrialWelcome>{children}</TrialWelcome>;
}
