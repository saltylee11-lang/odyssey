import { notFound } from 'next/navigation';
import { TrialNotebook } from '../TrialNotebook';

export default async function TrialPage({ params, searchParams }: {
  params: Promise<{screen?: string[]}>; searchParams: Promise<{day?: string}>;
}) {
  const route = (await params).screen?.join('/') || 'dashboard';
  if (!['dashboard','journal/new','timeline','search','celebrations','settings'].includes(route) && !/^journal\/[a-f\d-]{36}$/.test(route)) notFound();
  const day = Number((await searchParams).day);
  return <TrialNotebook route={route} day={Number.isSafeInteger(day) ? day : null} />;
}
