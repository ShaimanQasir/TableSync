import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MoveButtonsProps {
  /** What is being moved, for screen readers: "Move Naan earlier". */
  name: string;
  /** Arrows follow the layout: up and down for stacked sections, left and right for a grid. */
  direction: 'vertical' | 'horizontal';
  isFirst: boolean;
  isLast: boolean;
  disabled?: boolean;
  onMove: (step: -1 | 1) => void;
}

export function MoveButtons({ name, direction, isFirst, isLast, disabled = false, onMove }: MoveButtonsProps) {
  const [Earlier, Later] = direction === 'vertical' ? [ArrowUp, ArrowDown] : [ArrowLeft, ArrowRight];
  return (
    <>
      <Button variant="ghost" size="icon-sm" aria-label={`Move ${name} earlier`} disabled={disabled || isFirst} onClick={() => onMove(-1)}><Earlier /></Button>
      <Button variant="ghost" size="icon-sm" aria-label={`Move ${name} later`} disabled={disabled || isLast} onClick={() => onMove(1)}><Later /></Button>
    </>
  );
}
