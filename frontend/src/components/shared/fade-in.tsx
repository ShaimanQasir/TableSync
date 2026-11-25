'use client';

import { motion } from 'motion/react';
import type { ReactNode } from 'react';

/** Fades and lifts its children in; stagger a list by passing an increasing `index`. */
export function FadeIn({ children, index = 0, className }: { children: ReactNode; index?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: Math.min(index, 8) * 0.05 }}>
      {children}
    </motion.div>
  );
}
