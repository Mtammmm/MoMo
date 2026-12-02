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
import { isDomestic } from '@/mocks/catalog';
import {
  nightsOf, payBookingsFromFund, pendingBookings, pendingTotal, reserveTable, selectOption, setSelfArranged, startOuting,
} from '@/mocks/flow';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { KeoShell } from '@/components/KeoShell';
import { Button, ButtonLink, CATEGORY_ICON, EmptyState, Spinner, StatusPill } from '@/components/ui';
import { toast } from '@/components/Toast';

/** Options for one bookable item. "Chọn" only picks; payment happens later from the group fund. */
function ItemOptions({ o, item, canPick }: { o: Outing; item: ItineraryItem; canPick: boolean }) {
  const [state, setState] = useState<{ loading: boolean; error?: string; options: BookingOption[] }>({ loading: true, options: [] });
  const load = useCallback(() => {
    setState({ loading: true, options: [] });
    bookingService.search({ category: item.category, city: o.city, date: item.day, partySize: o.memberIds.length, placeId: item.placeId, nights: nightsOf(o) })
      .then((options) => setState({ loading: false, options: [...options].sort((a, b) => Number(b.id === item.optionId) - Number(a.id === item.optionId)).slice(0, 4) }))
      .catch((e) => setState({ loading: false, error: errorMessage(e), options: [] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.category, item.day, item.placeId, o.city, o.memberIds.length, o.dateRange.from, o.dateRange.to]);
  useEffect(load, [load]);

  if (state.loading) return <p className="flex items-center gap-2 py-3 text-caption text-text-2"><Spinner className="text-primary" />Đang tìm suất…</p>;
  if (state.error) return <p className="py-3 text-caption text-error-ink">{state.error} <button type="button" className="font-semibold underline" onClick={load}>Thử lại</button></p>;
  if (!state.options.length) {
    return <p className="py-3 text-caption text-text-2">Không còn suất phù hợp cho {o.memberIds.length} người. Mục này sẽ để tự túc.</p>;
  }
  return (
    <ul className="divide-y divide-divider">
      {state.options.map((opt) => {
        const picked = opt.id === item.optionId && !item.selfArranged;
        return (
          <li key={opt.id} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-body-strong">
                {opt.title}
                {picked && <span className="ml-1.5 rounded-pill bg-success-soft px-1.5 text-micro text-success-ink">Đã chọn</span>}
              </p>
              <p className="text-caption text-text-2">{opt.time} · còn {opt.seatsLeft} chỗ</p>
              <p className="text-caption"><b className="tabular">{formatVND(opt.pricePerPerson)}</b>/người · tổng {formatVND(opt.pricePerPerson * o.memberIds.length)}</p>
            </div>
            {!picked && (
              <Button size="md" full={false} variant="secondary" disabled={!canPick} onClick={() => { selectOption(o.id, item.id, opt); toast('Đã chọn, chưa trừ tiền', 'success'); }}>
                Chọn
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Restaurants and cafés: "Nhờ AI đặt bàn" (Grab Dine Out-style), no deposit. */
function TableReservation({ o, item, canAct }: { o: Outing; item: ItineraryItem; canAct: boolean }) {
  const [busy, setBusy] = useState(false);
  if (item.reservation) {
    return (
      <p className="mt-3 rounded-md bg-info-soft px-3 py-2 text-caption text-info-ink">
        Đã giữ bàn {item.reservation.partySize} người · mã <b className="tracking-wider">{item.reservation.code}</b> · thanh toán tại quán
      </p>
    );
  }
  if (!isDomestic(o.city)) return <p className="mt-2 text-caption text-text-2">Tự túc: quán ở nước ngoài chưa nhận đặt bàn qua MoMo.</p>;
  return (
    <div className="mt-3 space-y-1">
      <Button size="md" variant="secondary" loading={busy} disabled={!canAct} onClick={async () => {
        setBusy(true);
        try { await reserveTable(o.id, item.id); } catch (e) { toast(errorMessage(e), 'error'); } finally { setBusy(false); }
      }}>Nhờ AI đặt bàn</Button>
      {/* TODO(open): restaurants need a MoMo for Business feature to accept table bookings. */}
      <p className="text-micro text-text-2">Thử nghiệm: cần nhà hàng là đối tác MoMo for Business. Không cần cọc.</p>
    </div>
  );
}

function BookBody({ o }: { o: Outing }) {
  const me = useKeo((s) => s.currentUserId);
  const bookings = useKeo((s) => s.bookings);
  const funds = useKeo((s) => s.funds);
  const users = useKeo((s) => s.users);
  const [payOpen, setPayOpen] = useState(false);

  const bookable = o.itinerary.filter((i) => i.bookable);
  const dining = o.itinerary.filter((i) => !i.bookable && (i.category === 'food' || i.category === 'cafe'));
  const isOrganiser = me === o.organiserId;
  const fund = o.fundId ? funds[o.fundId] : undefined;
  const pend = pendingBookings(o);
  const due = pendingTotal(o);
  const canPick = isOrganiser && (o.status === 'planned' || o.status === 'funding');

  if (!bookable.length && !dining.length) {
    return <EmptyState title="Không có mục nào cần đặt" body="Kèo này không có gì đặt qua MoMo. Cứ sang bước góp quỹ nha."
      action={<ButtonLink href={`/keo/${o.id}/fund`}>Sang bước góp quỹ</ButtonLink>} />;
  }

  return (
    <div className="space-y-4">
      <p className="rounded-md bg-primary-soft px-3 py-2 text-caption text-primary">
        Chọn suất trước, <b>chưa trừ tiền</b>. Cả nhóm góp Quỹ Nhóm, đủ tiền thì người tạo kèo thanh toán tất cả bằng quỹ một lần.
      </p>
      {!isOrganiser && <p className="rounded-md bg-info-soft px-3 py-2 text-caption text-info-ink">Chỉ người tạo kèo chọn suất và thanh toán. Bạn xem trước ở đây nha.</p>}

      {pend.length > 0 && o.status !== 'planned' && (
        <section className="rounded-lg bg-surface p-4 shadow-card">
          <h2 className="text-body-strong">Thanh toán đặt chỗ bằng quỹ</h2>
          <p className="mt-1 text-caption text-text-2">{pend.length} mục · cần {formatVND(due)} · quỹ đang có {formatVND(fund?.balance ?? 0)}</p>
          {fund && fund.balance < due && <p className="mt-1 text-caption font-semibold text-warning-ink">Quỹ còn thiếu {formatVND(due - fund.balance)}. Chờ mọi người góp thêm nha.</p>}
          {isOrganiser && (
            <div className="mt-3"><Button disabled={!fund || fund.balance < due} onClick={() => setPayOpen(true)}>Thanh toán {formatVND(due)} bằng quỹ</Button></div>
          )}
        </section>
      )}

      {bookable.map((item) => {
        const booking = Object.values(bookings).find((b) => b.bookingId === item.bookingId);
        return (
          <section key={item.id} className="rounded-lg bg-surface p-4 shadow-card">
            <div className="flex items-start gap-3">
              <span className="text-2xl" aria-hidden>{CATEGORY_ICON[item.category]}</span>
              <div className="flex-1">
                <h2 className="text-body-strong">{item.title}</h2>
                <p className="text-caption text-text-2">{formatDate(item.day)} · {item.start} · {o.memberIds.length} người</p>
              </div>
              {item.bookingId ? <StatusPill kind="booked" /> : item.selfArranged ? <span className="rounded-pill bg-divider px-2.5 py-1 text-micro text-text-2">Tự túc</span> : null}
            </div>
            {booking ? (
              <p className="mt-3 rounded-md bg-info-soft px-3 py-2 text-caption text-info-ink">
                Mã đặt chỗ <b className="tracking-wider">{booking.code}</b> · {formatVND(booking.total)} · trả bằng {booking.source === 'wallet' ? 'Ví MoMo' : 'Quỹ Nhóm'}
              </p>
            ) : item.selfArranged ? (
              canPick && <button type="button" className="mt-2 min-h-[36px] text-caption font-semibold text-primary" onClick={() => setSelfArranged(o.id, item.id, false)}>Chọn suất trên MoMo</button>
            ) : (
              <>
                <ItemOptions o={o} item={item} canPick={canPick} />
                {canPick && (
                  <button type="button" className="min-h-[36px] text-caption text-text-2 underline" onClick={() => { setSelfArranged(o.id, item.id, true); toast('Mục này để tự túc'); }}>
                    Để tự túc, không đặt qua MoMo
                  </button>
                )}
              </>
            )}
          </section>
        );
      })}

      {dining.map((item) => (
        <section key={item.id} className="rounded-lg bg-surface p-4 shadow-card">
          <div className="flex items-start gap-3">
            <span className="text-2xl" aria-hidden>{CATEGORY_ICON[item.category]}</span>
            <div className="flex-1">
              <h2 className="text-body-strong">{item.title}</h2>
              <p className="text-caption text-text-2">{formatDate(item.day)} · {item.start} · {o.memberIds.length} người</p>
            </div>
          </div>
          <TableReservation o={o} item={item} canAct={isOrganiser && o.status !== 'done' && o.status !== 'cancelled'} />
        </section>
      ))}

      {fund && users[me] && (
        <ConfirmSheet open={payOpen} onOpenChange={setPayOpen} title="Thanh toán đặt chỗ bằng quỹ" payer={users[me]} amount={due}
          successText={t('status.booked')}
          rows={[
            ...pend.map((p) => ({ label: p.item.title.split(' · ')[0], value: formatVND(p.total) })),
            { label: 'Nguồn tiền', value: `Quỹ Nhóm "${fund.name}" · còn ${formatVND(fund.balance)}` },
          ]}
          note="Tiền được trừ từ Quỹ Nhóm sau khi bấm xác nhận. Mọi thành viên xem được khoản chi này."
          confirmLabel={`Xác nhận thanh toán ${formatVND(due)} từ quỹ`}
          onConfirm={() => payBookingsFromFund(o.id)} />
      )}
    </div>
  );
}

/** K06 Booking: pick options now, pay from the group fund later (feedback 2026-12-02). */
export default function BookPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const me = useKeo((s) => s.currentUserId);
  return (
    <KeoShell id={id} title="Đặt chỗ"
      footer={(o) => {
        if (me !== o.organiserId) return null;
        if (o.status === 'planned') {
          const picked = pendingBookings(o).length;
          return (
            <>
              <Button onClick={() => router.push(`/keo/${id}/fund`)}>{picked ? `Tiếp: tạo quỹ để thanh toán ${picked} mục` : 'Bỏ qua, sang bước góp quỹ'}</Button>
              <p className="text-center text-micro text-text-2">Mục chưa chọn sẽ để tự túc. Bạn quay lại chọn bất cứ lúc nào trước khi thanh toán.</p>
            </>
          );
        }
        if (o.status === 'booked' || (o.status === 'funding' && !pendingBookings(o).length)) {
          return <Button onClick={() => { startOuting(id); toast('Chúc cả nhóm đi chơi vui!', 'success'); router.push(`/keo/${id}/split`); }}>Bắt đầu chuyến đi</Button>;
        }
        return null;
      }}>
      {(o) => <BookBody o={o} />}
    </KeoShell>
  );
}
