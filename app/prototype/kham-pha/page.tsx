import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DesignDemo } from './design-demo';

export const metadata: Metadata = { title: 'Demo thiết kế Khám phá', robots: { index: false } };

export default async function ExplorePrototype({ searchParams }: {
  searchParams: Promise<{ variant?: string }>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();

  const { variant } = await searchParams;
  return <DesignDemo initialVariant={variant === 'B' || variant === 'C' ? variant : 'A'} />;
}
