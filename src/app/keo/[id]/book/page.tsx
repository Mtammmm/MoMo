'use client';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { BookingOption, ItineraryItem, Outing } from '@/domain/types';
import { useKeo } from '@/store/keo';
import { formatVND } from '@/domain/format';
import { t } from '@/i18n/vi';
import { formatDate } from '@/lib/util';
import { errorMessage } from '@/mocks/errors';
import { bookingService } from '@/mocks/services';
import { confirmBooking, nightsOf, prepareBooking } from '@/mocks/flow';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { KeoShell } from '@/components/KeoShell';
import { Button, ButtonLink, CATEGORY_ICON, EmptyState, Spinner, StatusPill } from '@/components/ui';
import { toast } from '@/components/Toast';

interface Pending { item: ItineraryItem; option: BookingOption; holdId: string; total: number; }

function ItemOptions({ o, item, canBook, onPick, picking }: {
  o: Outing; item: ItineraryItem; canBook: boolean; onPick: (item: ItineraryItem, opt: BookingOption) => void; picking: string | null;
}) {
  const [state, setState] = useState<{ loading: boolean; error?: string; options: BookingOption[] }>({ loading: true, options: [] });
  const load = useCallback(() => {
    setState({ loading: true, options: [] });
    bookingService.search({ category: item.category, city: o.city, date: item.day, partySize: o.memberIds.length, placeId: item.placeId, nights: nightsOf(o) })
      // The option picked while planning comes first.
      .then((options) => setState({ loading: false, options: [...options].sort((a, b) => Number(b.id === item.optionId) - Number(a.id === item.optionId)).slice(0, 3) }))
      .catch((e) => setState({ loading: false, error: errorMessage(e), options: [] }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.category, item.day, item.placeId, item.optionId, o.city, o.memberIds.length, o.dateRange.from, o.dateRange.to]);
  useEffect(load, [load]);

  if (state.loading) return <p className="flex items-center gap-2 py-3 text-caption text-text-2"><Spinner className="text-primary" />Đang tìm suất…</p>;
  if (state.error) return <p className="py-3 text-caption text-error-ink">{state.error} <button type="button" className="font-semibold underline" onClick={load}>Thử lại</button></p>;
  if (!state.options.length) return <p className="py-3 text-caption text-text-2">Không còn suất phù hợp cho {o.memberIds.length} người.</p>;
  return (
    <ul className="divide-y divide-divider">
      {state.options.map((opt) => (
        <li key={opt.id} className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-body-strong">{opt.title}{opt.id === item.optionId && <span className="ml-1.5 rounded-pill bg-success-soft px-1.5 text-micro text-success-ink">Bạn đã chọn</span>}</p>
            <p className="text-caption text-text-2">{opt.time} · còn {opt.seatsLeft} chỗ</p>
            <p className="text-caption"><b className="tabular">{formatVND(opt.pricePerPerson)}</b>/người · tổng {formatVND(opt.pricePerPerson * o.memberIds.length)}</p>
          </div>
          <Button size="md" full={false} disabled={!canBook || Boolean(picking)} loading={picking === opt.id} onClick={() => onPick(item, opt)}>Chọn</Button>
        </li>
      ))}
    </ul>
  );
}

function BookBody({ o }: { o: Outing }) {
  const me = useKeo((s) => s.currentUserId);
  const users = useKeo((s) => s.users);
  const bookings = useKeo((s) => s.bookings);
  const funds = useKeo((s) => s.funds);
  const [picking, setPicking] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [open, setOpen] = useState(false);

  const items = o.itinerary.filter((i) => i.bookable);
  if (!items.length) {
    return <EmptyState title="Chưa có mục nào để đặt" body="Khi lịch trình có mục “Đặt được trên MoMo”, bạn đặt ở đây."
      action={<ButtonLink href={`/keo/${o.id}/plan`}>Xem lịch trình</ButtonLink>} />;
  }
  const isOrganiser = me === o.organiserId;
  const fund = o.fundId ? funds[o.fundId] : undefined;

  async function pick(item: ItineraryItem, option: BookingOption) {
    setPicking(option.id);
    try {
      const hold = await prepareBooking(o.id, option.id);
      setPending({ item, option, holdId: hold.holdId, total: hold.total });
      setOpen(true);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setPicking(null);
    }
  }

  return (
    <div className="space-y-4">
      {!isOrganiser && <p className="rounded-md bg-info-soft px-3 py-2 text-caption text-info-ink">Chỉ người tạo kèo đặt chỗ. Bạn xem trước các suất ở đây nha.</p>}
      {items.map((item) => {
        const booking = Object.values(bookings).find((b) => b.bookingId === item.bookingId);
        return (
          <section key={item.id} className="rounded-lg bg-surface p-4 shadow-card">
            <div className="flex items-start gap-3">
              <span className="text-2xl" aria-hidden>{CATEGORY_ICON[item.category]}</span>
              <div className="flex-1">
                <h2 className="text-body-strong">{item.title}</h2>
                <p className="text-caption text-text-2">{formatDate(item.day)} · {item.start} · {o.memberIds.length} người</p>
              </div>
              {item.bookingId && <StatusPill kind="booked" />}
            </div>
            {booking ? (
              <p className="mt-3 rounded-md bg-info-soft px-3 py-2 text-caption text-info-ink">
                Mã đặt chỗ <b className="tracking-wider">{booking.code}</b> · {formatVND(booking.total)} · trả bằng {booking.source === 'wallet' ? 'Ví MoMo' : 'Quỹ Nhóm'}
              </p>
            ) : (
              <ItemOptions o={o} item={item} canBook={isOrganiser && o.status !== 'cancelled'} onPick={pick} picking={picking} />
            )}
          </section>
        );
      })}

      {pending && users[me] && (
        <ConfirmSheet open={open} onOpenChange={setOpen} title={t('confirm.bookTitle')} payer={users[me]} amount={pending.total}
          successText={t('status.booked')}
          rows={[
            { label: 'Dịch vụ', value: pending.option.title },
            { label: 'Thời gian', value: `${formatDate(pending.item.day)} · ${pending.option.time}` },
            { label: 'Số người', value: o.memberIds.length },
          ]}
          sources={[
            { value: 'wallet', label: 'Ví MoMo' },
            {
              value: 'fund',
              label: fund ? `Quỹ Nhóm "${fund.name}"` : 'Quỹ Nhóm',
              hint: fund ? `Số dư ${formatVND(fund.balance)}` : 'Chưa tạo quỹ cho kèo này',
              disabled: !fund || fund.balance < pending.total,
            },
          ]}
          onConfirm={(source) => confirmBooking(o.id, pending.item.id, pending.option, pending.holdId, source === 'fund' && fund ? { fundId: fund.id } : 'wallet')}
          onDone={() => setPending(null)}
        />
      )}
    </div>
  );
}

/** K06 Booking options. */
export default function BookPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  return (
    <KeoShell id={id} title="Đặt chỗ"
      footer={(o) => {
        const items = o.itinerary.filter((i) => i.bookable);
        if (!items.length || !items.every((i) => i.bookingId)) return null;
        return <Button onClick={() => router.push(`/keo/${id}/fund`)}>Tiếp: góp quỹ nhóm</Button>;
      }}>
      {(o) => <BookBody o={o} />}
    </KeoShell>
  );
}
