import { ReleaseHistory } from './ReleaseHistory';

export const metadata = { title: '版本记录 · 奥德赛' };
export default function VersionsPage() {
  return <ReleaseHistory backHref="/settings" />;
}
