'use client';
import { useRouter } from 'next/navigation';
import { useKeo } from '@/store/keo';
import { t } from '@/i18n/vi';
import { formatRange } from '@/lib/util';
import { nextActionLabel, startNewKeo } from '@/mocks/flow';
import { AppHeader } from '@/components/AppHeader';
import { StepTracker } from '@/components/StepTracker';
import { AvatarStack, Button, Card, EmptyState } from '@/components/ui';
import { ChevronDown, Plus } from '@/components/icons';
import type { Outing } from '@/domain/types';

function KeoCard({ o }: { o: Outing }) {
  const state = useKeo.getState();
  const users = useKeo((s) => s.users);
  useKeo((s) => s.requests); // re-render when payments change the next action
  useKeo((s) => s.availability);
  useKeo((s) => s.fundTxs);
  const members = o.memberIds.map((id) => users[id]).filter(Boolean);
  return (
    <Card href={`/keo/${o.id}`} className="space-y-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-body-strong">{o.title}</p>
          <p className="text-caption text-text-2">{formatRange(o.dateRange.from, o.dateRange.to)} · {o.city}</p>
        </div>
        <AvatarStack users={members} />
      </div>
      <StepTracker status={o.status} mini />
      <p className="text-caption font-semibold text-primary">{nextActionLabel(o, state)}</p>
    </Card>
  );
}

/** K01 Kèo list. */
export default function KeoListPage() {
  const router = useRouter();
  const outings = useKeo((s) => s.outings);
  const all = Object.values(outings).filter((o) => o.status !== 'cancelled').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const active = all.filter((o) => o.status !== 'done');
  const done = all.filter((o) => o.status === 'done');

  function create() {
    const id = startNewKeo();
    router.push(`/keo/${id}`);
  }

  return (
    <div className="flex min-h-dvh flex-col sm:min-h-[844px]">
      <AppHeader title="Lên Kèo" back="/" showBadge />
      <main className="flex-1 px-4 pb-6 pt-3">
        {all.length === 0 ? (
          <EmptyState title={t('empty.keo.title')} body={t('empty.keo.body')} action={<Button onClick={create}>{t('empty.keo.cta')}</Button>} />
        ) : (
          <>
            <Button onClick={create}><Plus size={20} />{t('cta.newKeo')}</Button>
            <h2 className="mb-2 mt-6 text-title-2">Đang diễn ra</h2>
            {active.length ? (
              <div className="space-y-3">{active.map((o) => <KeoCard key={o.id} o={o} />)}</div>
            ) : <p className="text-caption text-text-2">Không có kèo nào đang diễn ra.</p>}
            {done.length > 0 && (
              <details className="group mt-6">
                <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between text-title-2">
                  Đã xong ({done.length})
                  <ChevronDown className="transition-transform duration-base group-open:rotate-180" />
                </summary>
                <div className="mt-2 space-y-3">{done.map((o) => <KeoCard key={o.id} o={o} />)}</div>
              </details>
            )}
          </>
        )}
      </main>
    </div>
  );
}
