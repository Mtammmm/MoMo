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
import { Sheet } from '@/components/Sheet';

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
      <PriceExplainer />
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
      <p className="text-caption text-text-2">Giá là dự kiến. Giá chính xác hiện khi bạn chọn suất ở màn Đặt chỗ; tiền chỉ trừ từ Quỹ Nhóm khi bấm thanh toán.</p>
    </div>
  );
}

/** Answers "giá dự kiến dựa trên cái gì?" (feedback 2026-12-02). */
function PriceExplainer() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="min-h-[36px] text-caption font-semibold text-primary underline">Giá dự kiến tính thế nào?</button>
      <Sheet open={open} onOpenChange={setOpen} title="Giá dự kiến tính thế nào?">
        <dl className="space-y-3 text-body">
          <div><dt className="text-body-strong">Giá MoMo</dt><dd className="text-text-2">Giá của suất trong tiện ích đặt chỗ MoMo (vé xe, tàu, máy bay, khách sạn, vé phim, tour), mỗi người. Đúng bằng số tiền trả khi đặt. <i>Trong bản thử nghiệm là dữ liệu giả lập.</i></dd></div>
          <div><dt className="text-body-strong">Tham khảo</dt><dd className="text-text-2">Chi phí cho chỗ tham quan lấy từ internet hoặc cẩm nang du lịch (vé vào cửa, ăn uống tại chỗ). Không đặt qua MoMo nên chỉ để ước lượng ngân sách.</dd></div>
          <div><dt className="text-body-strong">Ước tính</dt><dd className="text-text-2">Mức chi trung bình cho bữa ăn, cà phê… trong chuyến, do trợ lý ước lượng theo loại hoạt động và điểm đến.</dd></div>
          <div><dt className="text-body-strong">Tổng dự kiến/người</dt><dd className="text-text-2">Cộng tất cả các mục trên. Thanh ngân sách so với ngân sách mỗi người bạn đặt. Quỹ Nhóm = tiền đặt chỗ qua MoMo + chi tiêu trong chuyến.</dd></div>
        </dl>
      </Sheet>
    </>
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
            <Button className="flex-1" onClick={() => router.push(`/keo/${id}/book`)}>{left ? 'Chọn suất đặt chỗ' : 'Xem đặt chỗ'}</Button>
          </div>
        );
      }}>
      {(o) => <PlanBody o={o} />}
    </KeoShell>
  );
}
