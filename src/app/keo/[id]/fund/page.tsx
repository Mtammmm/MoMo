'use client';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { FundTx, Outing } from '@/domain/types';
import { useKeo, nameOf } from '@/store/keo';
import { formatVND } from '@/domain/format';
import { parseAmount } from '@/domain/parse';
import { t } from '@/i18n/vi';
import { errorMessage } from '@/mocks/errors';
import { contributionsOf } from '@/mocks/fundCore';
import { groupFundService } from '@/mocks/services';
import {
  atLeast, contributeToFund, createFundForOuting, finishOuting, fundBreakdown, fundSharePerPerson, fundTarget, pendingBookings, pendingTotal, remindFund, startOuting,
} from '@/mocks/flow';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { KeoShell } from '@/components/KeoShell';
import { Sheet } from '@/components/Sheet';
import { Button, ButtonLink, Card, Chip, EmptyState, MoneyRow, SectionTitle, Spinner } from '@/components/ui';
import { toast } from '@/components/Toast';

const TX_LABEL: Record<FundTx['kind'], string> = { contribute: 'Nạp quỹ', pay: 'Thanh toán', refund: 'Hoàn quỹ', withdraw_request: 'Yêu cầu rút' };

function Ledger({ fundId, open, onOpenChange }: { fundId: string; open: boolean; onOpenChange: (v: boolean) => void }) {
  const [txs, setTxs] = useState<FundTx[] | null>(null);
  useEffect(() => {
    if (!open) return;
    setTxs(null);
    void groupFundService.ledger(fundId).then(setTxs);
  }, [open, fundId]);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Thu/chi của quỹ" description={t('fund.transparency')}>
      {!txs ? <p className="flex justify-center py-6"><Spinner className="text-primary" /></p> : txs.length === 0 ? (
        <p className="py-6 text-center text-body text-text-2">Chưa có giao dịch nào.</p>
      ) : (
        <ul className="divide-y divide-divider">
          {txs.map((x) => (
            <li key={x.id} className="flex items-center gap-3 py-3">
              <div className="flex-1">
                <p className="text-body-strong">{x.memo}</p>
                <p className="text-caption text-text-2">{TX_LABEL[x.kind]} · {nameOf(x.userId)} · {new Date(x.at).toLocaleDateString('vi-VN')}</p>
              </div>
              <span className={`text-amount tabular ${x.kind === 'contribute' ? 'text-success-ink' : 'text-text'}`}>
                {x.kind === 'contribute' ? '+' : '-'}{formatVND(x.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

function FundBody({ o }: { o: Outing }) {
  const router = useRouter();
  const me = useKeo((s) => s.currentUserId);
  const users = useKeo((s) => s.users);
  const funds = useKeo((s) => s.funds);
  const fundTxs = useKeo((s) => s.fundTxs);
  const [creating, setCreating] = useState(false);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [amountText, setAmountText] = useState('');
  const isOrganiser = me === o.organiserId;
  const fund = o.fundId ? funds[o.fundId] : undefined;

  if (!atLeast(o, 'planned')) {
    return <EmptyState title="Chưa tới bước góp quỹ" body="Chốt kèo và lên lịch trình trước, rồi mới tạo quỹ nhóm nha."
      action={<ButtonLink href={`/keo/${o.id}/vote`}>Đi tới bình chọn</ButtonLink>} />;
  }

  if (!fund) {
    return (
      <EmptyState icon={<span className="text-3xl" aria-hidden>💰</span>} title="Chưa có quỹ nhóm"
        body={(() => {
          const { bookings, onTrip } = fundBreakdown(o);
          return `Cả hội góp vào một quỹ chung, dự kiến ${formatVND(fundTarget(o))}` +
            (bookings ? `: ${formatVND(bookings)} cho các mục đặt qua MoMo + ${formatVND(onTrip)} chi tiêu trong chuyến. Đủ tiền thì thanh toán đặt chỗ bằng quỹ.` : ' cho chi tiêu trong chuyến.') +
            ` ${t('fund.transparency')}`;
        })()}
        action={isOrganiser ? (
          <Button loading={creating} onClick={async () => {
            setCreating(true);
            try { await createFundForOuting(o.id); toast('Đã tạo quỹ nhóm', 'success'); } catch (e) { toast(errorMessage(e), 'error'); } finally { setCreating(false); }
          }}>Tạo quỹ nhóm</Button>
        ) : <p className="text-caption text-text-2">Chờ {nameOf(o.organiserId)} tạo quỹ nha.</p>}
      />
    );
  }

  const paid = contributionsOf(fundTxs, fund.id);
  const share = fundSharePerPerson(o);
  const myOwed = Math.max(share - (paid[me] ?? 0), 0);
  const pct = fund.target ? Math.min(100, Math.round((fund.balance / fund.target) * 100)) : 0;
  const amount = parseAmount(amountText) ?? 0;

  return (
    <div className="space-y-4">
      <Card hero>
        <p className="text-caption opacity-90">Quỹ Nhóm</p>
        <p className="text-body-strong">{fund.name}</p>
        <p className="mt-2 text-display tabular">{formatVND(fund.balance)}</p>
        {fund.target && (
          <>
            <div className="mt-3 h-2 overflow-hidden rounded-pill bg-white/25" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Tiến độ góp quỹ">
              <div className="h-full rounded-pill bg-white" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1.5 text-caption opacity-90">Mục tiêu {formatVND(fund.target)} · mỗi người {formatVND(share)}</p>
          </>
        )}
      </Card>
      {(() => {
        const { bookings, onTrip } = fundBreakdown(o);
        const due = pendingTotal(o);
        return (
          <div className="rounded-lg bg-surface p-4 text-caption shadow-card">
            <div className="flex justify-between"><span className="text-text-2">Đặt chỗ qua MoMo</span><b className="tabular">{formatVND(bookings)}</b></div>
            <div className="mt-1 flex justify-between"><span className="text-text-2">Chi tiêu trong chuyến (dự kiến)</span><b className="tabular">{formatVND(onTrip)}</b></div>
            {due > 0 && (
              <div className="mt-3 border-t border-divider pt-3">
                {fund.balance >= due ? (
                  <>
                    <p className="font-semibold text-success-ink">Quỹ đã đủ {formatVND(due)} để thanh toán {pendingBookings(o).length} mục đặt chỗ.</p>
                    {isOrganiser && <div className="mt-2"><Button size="md" onClick={() => router.push(`/keo/${o.id}/book`)}>Thanh toán đặt chỗ bằng quỹ</Button></div>}
                  </>
                ) : (
                  <p className="text-warning-ink">Cần thêm {formatVND(due - fund.balance)} để thanh toán đặt chỗ ({formatVND(due)}).</p>
                )}
              </div>
            )}
          </div>
        );
      })()}
      <p className="text-caption text-text-2">{t('fund.transparency')}</p>

      <div className="grid grid-cols-2 gap-2">
        <Button size="md" onClick={() => { setAmountText(String(myOwed || share)); setTopUpOpen(true); }} disabled={!fund.open}>{t('cta.topUpFund')}</Button>
        <Button size="md" variant="secondary" onClick={() => setLedgerOpen(true)}>Xem thu/chi</Button>
        {isOrganiser && (
          <>
            <Button size="md" variant="secondary" onClick={async () => {
              const r = await remindFund(o.id);
              toast(r.sent ? `Đã nhắc ${r.sent} người` : r.skipped ? 'Bạn vừa nhắc rồi, 12 giờ sau mới nhắc lại được' : 'Mọi người góp đủ rồi');
            }}>{t('cta.remindFund')}</Button>
            {o.status === 'ongoing' && <Button size="md" variant="secondary" onClick={() => router.push(`/keo/${o.id}/split`)}>Trả chi tiêu bằng quỹ</Button>}
          </>
        )}
      </div>

      <SectionTitle>Thành viên</SectionTitle>
      <div className="divide-y divide-divider rounded-lg bg-surface px-4 shadow-card">
        {o.memberIds.map((u) => {
          const c = paid[u] ?? 0;
          return (
            <MoneyRow key={u} user={users[u]} note={c ? `Đã góp ${formatVND(c)}` : 'Chưa góp'} pill={c >= share ? 'contributed' : 'notContributed'} />
          );
        })}
      </div>

      {users[me] && (
        <ConfirmSheet open={topUpOpen} onOpenChange={setTopUpOpen} title="Nạp quỹ" payer={users[me]} amount={amount}
          successText="Đã góp quỹ"
          extra={
            <div>
              <label htmlFor="amount" className="text-body-strong">Số tiền góp</label>
              <input id="amount" inputMode="numeric" value={amountText} onChange={(e) => setAmountText(e.target.value)}
                className="mt-1 h-12 w-full rounded-md border border-border px-3 text-title-2 tabular" />
              <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto">
                {[share, 100_000, 500_000].filter((v, i, a) => a.indexOf(v) === i).map((v) => (
                  <Chip key={v} selected={amount === v} onClick={() => setAmountText(String(v))}>{formatVND(v)}</Chip>
                ))}
              </div>
            </div>
          }
          rows={[{ label: 'Vào quỹ', value: fund.name }, { label: 'Nguồn tiền', value: 'Ví MoMo' }]}
          onConfirm={() => contributeToFund(o.id, amount)}
        />
      )}
      <Ledger fundId={fund.id} open={ledgerOpen} onOpenChange={setLedgerOpen} />
    </div>
  );
}

/** K07 Group fund (Quỹ Nhóm). */
export default function FundPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const me = useKeo((s) => s.currentUserId);
  return (
    <KeoShell id={id} title="Quỹ nhóm"
      footer={(o) => {
        if (me !== o.organiserId || !o.fundId) return null;
        // Bookings are paid from the fund first; the trip starts once nothing is waiting for payment.
        if (o.status === 'booked' || (o.status === 'funding' && !pendingBookings(o).length)) {
          return <Button onClick={() => { startOuting(id); toast('Chúc cả nhóm đi chơi vui!', 'success'); }}>Bắt đầu chuyến đi</Button>;
        }
        if (o.status === 'ongoing') {
          return <Button onClick={() => { finishOuting(id); router.push(`/keo/${id}/split`); }}>Kết thúc & chia tiền</Button>;
        }
        return null;
      }}>
      {(o) => <FundBody o={o} />}
    </KeoShell>
  );
}
