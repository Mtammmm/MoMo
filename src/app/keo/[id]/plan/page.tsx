'use client';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Outing } from '@/domain/types';
import { useKeo } from '@/store/keo';
import { estPerPerson } from '@/domain/budget';
import { t } from '@/i18n/vi';
import { formatDate } from '@/lib/util';
import { updateItineraryItem } from '@/mocks/flow';
import { KeoShell } from '@/components/KeoShell';
import { ItineraryItem } from '@/components/ItineraryItem';
import { BudgetBar, Button, ButtonLink, EmptyState } from '@/components/ui';

function PlanBody({ o }: { o: Outing }) {
  const me = useKeo((s) => s.currentUserId);
  const [editing, setEditing] = useState<string | null>(null);
  if (!o.itinerary.length) {
    return <EmptyState title="Chưa có lịch trình" body="Chốt kèo xong, trợ lý sẽ lên lịch trình dự kiến cho cả nhóm."
      action={<ButtonLink href={`/keo/${o.id}/vote`}>Đi tới bình chọn</ButtonLink>} />;
  }
  const days = [...new Set(o.itinerary.map((i) => i.day))];
  const editable = me === o.organiserId && o.status !== 'done' && o.status !== 'cancelled';
  return (
    <div className="space-y-4">
      <BudgetBar est={estPerPerson(o.itinerary)} budget={o.budgetPerPerson} />
      {days.map((d, idx) => (
        <section key={d}>
          <h2 className="mb-2 text-title-2">Ngày {idx + 1} · {formatDate(d)}</h2>
          {o.itinerary.filter((i) => i.day === d).map((i) => (
            <ItineraryItem key={i.id} item={i} editable={editable && !i.bookingId} editing={editing === i.id}
              onEdit={() => setEditing(i.id)} onCancel={() => setEditing(null)}
              onSave={(p) => { updateItineraryItem(o.id, i.id, p); setEditing(null); }} />
          ))}
        </section>
      ))}
      <p className="text-caption text-text-2">Giá là dự kiến. Giá chính xác hiện khi bạn chọn suất ở bước đặt chỗ.</p>
    </div>
  );
}

/** K05 Itinerary. */
export default function PlanPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  return (
    <KeoShell id={id} title="Lịch trình"
      footer={(o) => {
        if (!o.itinerary.length) return null;
        const left = o.itinerary.filter((i) => i.bookable && !i.bookingId).length;
        return (
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => router.push(`/keo/${id}?hint=${encodeURIComponent('Rẻ hơn')}`)}>{t('cta.askAi')}</Button>
            <Button className="flex-1" onClick={() => router.push(`/keo/${id}/book`)}>{left ? t('cta.bookSelected') : 'Xem đặt chỗ'}</Button>
          </div>
        );
      }}>
      {(o) => <PlanBody o={o} />}
    </KeoShell>
  );
}
