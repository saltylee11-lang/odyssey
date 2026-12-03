import { ReleaseHistory } from '../../../settings/versions/ReleaseHistory';

export const metadata = { title: '版本记录 · 奥德赛' };
export default function TrialVersionsPage() {
  return <ReleaseHistory backHref="/trial/settings" />;
}
