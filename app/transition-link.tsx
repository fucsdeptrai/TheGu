'use client';

import Link from 'next/link';
import { createContext, useContext, type ComponentProps } from 'react';

export const PageNavigation = createContext<(href: string) => boolean>(() => false);

type Props = Omit<ComponentProps<typeof Link>, 'href' | 'replace' | 'scroll'> & { href: string };

export function TransitionLink({ href, onNavigate, ...props }: Props) {
  const navigate = useContext(PageNavigation);

  return <Link {...props} href={href} onNavigate={event => {
    if (navigate(href)) event.preventDefault();
    else onNavigate?.(event);
  }} />;
}
