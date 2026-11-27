import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { newStep, type StepDraft } from '@/features/staff/menu/dish-form';

/** The steps cooks follow on the kitchen screen. Guests never see them. */
export function RecipeFields({ steps, error, onChange }: { steps: StepDraft[]; error?: string; onChange: (steps: StepDraft[]) => void }) {
  const change = (key: string, next: Partial<StepDraft>) => onChange(steps.map((s) => (s.key === key ? { ...s, ...next } : s)));
  return (
    <div className="space-y-3">
      <ol className="space-y-2">
        {steps.map((step, index) => (
          <li key={step.key} className="flex items-start gap-2">
            <span className="mt-1.5 grid size-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold">{index + 1}</span>
            <Textarea className="min-h-9 flex-1" maxLength={500} placeholder="What the cook does" aria-label={`Step ${index + 1}`} value={step.instruction} onChange={(e) => change(step.key, { instruction: e.target.value })} />
            <Input className="w-20" inputMode="decimal" placeholder="min" aria-label={`Minutes for step ${index + 1}`} value={step.minutes} onChange={(e) => change(step.key, { minutes: e.target.value })} />
            <Button type="button" variant="ghost" size="icon-sm" className="mt-0.5" aria-label={`Remove step ${index + 1}`} onClick={() => onChange(steps.filter((s) => s.key !== step.key))}><Trash2 /></Button>
          </li>
        ))}
      </ol>
      <Button type="button" variant="outline" size="sm" disabled={steps.length >= 30} onClick={() => onChange([...steps, newStep()])}><Plus /> Add step</Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
