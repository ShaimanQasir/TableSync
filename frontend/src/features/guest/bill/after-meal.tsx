'use client';

import { Mail, Star } from 'lucide-react';
import { useState } from 'react';
import { LoadingButton } from '@/components/shared/loading-button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useEmailReceipt, useSubmitReview } from '@/hooks/use-guest-data';
import { cn } from '@/lib/utils';

/** Shown once the guest has paid: the receipt by email, and a one-tap rating. */
export function AfterMeal({ billId }: { billId: string }) {
  const [email, setEmail] = useState('');
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const receipt = useEmailReceipt();
  const review = useSubmitReview();

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><Mail className="size-4 text-primary" /> Get your receipt</CardTitle>
          <CardDescription>We will email it to you. The address is not stored.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); receipt.mutate({ billId, email: email.trim() }); }}>
            <Input type="email" required placeholder="you@example.com" aria-label="Email for the receipt" value={email} onChange={(e) => setEmail(e.target.value)} />
            <LoadingButton type="submit" loading={receipt.isPending}>Send</LoadingButton>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">How was your meal?</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-1" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((value) => (
              <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} star${value > 1 ? 's' : ''}`} onClick={() => setRating(value)} className="rounded p-1 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                <Star className={cn('size-7', value <= rating ? 'fill-primary text-primary' : 'text-muted-foreground')} />
              </button>
            ))}
          </div>
          <Textarea placeholder="Anything we should know? (optional)" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
          <LoadingButton className="w-full" disabled={rating === 0} loading={review.isPending} onClick={() => review.mutate({ rating, comment: comment.trim() || undefined })}>Send feedback</LoadingButton>
        </CardContent>
      </Card>
    </div>
  );
}
