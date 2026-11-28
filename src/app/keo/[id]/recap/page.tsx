'use client';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Outing } from '@/domain/types';
import { useKeo } from '@/store/keo';
import { formatVND } from '@/domain/format';
import { categoryTotals, EXPENSE_CATEGORIES } from '@/domain/budget';
import { t } from '@/i18n/vi';
import { formatRange } from '@/lib/util';
import { cloneKeo, outingSplit } from '@/mocks/flow';
import { KeoShell } from '@/components/KeoShell';
import { AvatarStack, Button, ButtonLink, Card, EmptyState, MoneyRow, SectionTitle } from '@/components/ui';
import { Share } from '@/components/icons';
import { toast } from '@/components/Toast';

const BAR = ['#D42A87', '#2F6FED', '#13A89E', '#8E8E99'];

/** Draws the recap as a 1080×1350 image and shares or downloads it. */
async function shareRecapImage(o: Outing, total: number, per: number, cats: { label: string; value: number }[]) {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const g = c.getContext('2d');
  if (!g) throw new Error('no canvas');
  const font = getComputedStyle(document.body).fontFamily;
  const grad = g.createLinearGradient(0, 0, 1080, 1350);
  grad.addColorStop(0, '#E0368F');
  grad.addColorStop(1, '#8F1259');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1080, 1350);
  g.strokeStyle = 'rgba(255,255,255,.07)';
  g.lineWidth = 2;
  for (let r = 40; r < 1700; r += 26) { g.beginPath(); g.arc(1150, -80, r, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = '#fff';
  g.font = `600 40px ${font}`;
  g.fillText('Lên Kèo · Tổng kết', 80, 140);
  g.font = `700 68px ${font}`;
  g.fillText(o.title, 80, 240, 920);
  g.font = `400 36px ${font}`;
  g.fillText(`${formatRange(o.dateRange.from, o.dateRange.to)} · ${o.memberIds.length} người`, 80, 300);
  g.fillText('Tổng chi', 80, 430);
  g.font = `700 120px ${font}`;
  g.fillText(formatVND(total), 80, 550);
  g.font = `600 48px ${font}`;
  g.fillText(`${formatVND(per)}/người`, 80, 625);
  const max = Math.max(1, ...cats.map((x) => x.value));
  cats.forEach((cat, i) => {
    const y = 760 + i * 120;
    g.font = `500 36px ${font}`;
    g.fillStyle = '#fff';
    g.fillText(cat.label, 80, y);
    g.textAlign = 'right';
    g.fillText(formatVND(cat.value), 1000, y);
    g.textAlign = 'left';
    g.fillStyle = 'rgba(255,255,255,.2)';
    g.fillRect(80, y + 24, 920, 22);
    g.fillStyle = '#fff';
    g.fillRect(80, y + 24, Math.round((920 * cat.value) / max), 22);
  });
  g.font = `500 26px ${font}`;
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.fillText(t('badge.prototype'), 80, 1280);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  if (!blob) throw new Error('no image');
  const file = new File([blob], 'tong-ket-len-keo.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: o.title });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Đã tải ảnh tổng kết', 'success');
}

function RecapBody({ o }: { o: Outing }) {
  const router = useRouter();
  const s = useKeo();
  const [sharing, setSharing] = useState(false);
  if (o.status !== 'done') {
    return <EmptyState icon={<span className="text-3xl" aria-hidden>🎉</span>} title="Chưa có tổng kết" body="Khi mọi người trả xong phần chia tiền, tổng kết sẽ hiện ở đây."
      action={<ButtonLink href={`/keo/${o.id}/split`}>Xem chia tiền</ButtonLink>} />;
  }
  const split = outingSplit(o, s);
  const per = Math.round(split.total / o.memberIds.length);
  const totals = categoryTotals(o.expenses);
  const cats = EXPENSE_CATEGORIES.map((c) => ({ label: c.label, value: totals[c.key] }));
  const max = Math.max(1, ...cats.map((c) => c.value));
  const members = o.memberIds.map((u) => s.users[u]).filter(Boolean);

  return (
    <div className="space-y-4">
      <Card hero>
        <p className="text-caption opacity-90">{o.title} · {formatRange(o.dateRange.from, o.dateRange.to)}</p>
        <p className="mt-2 text-caption opacity-90">Tổng chi</p>
        <p className="text-display tabular">{formatVND(split.total)}</p>
        <div className="mt-2 flex items-center justify-between">
          <p className="text-body-strong">{formatVND(per)}/người</p>
          <AvatarStack users={members} size={24} max={5} />
        </div>
      </Card>

      <SectionTitle>Chi theo loại</SectionTitle>
      <div className="space-y-3 rounded-lg bg-surface p-4 shadow-card">
        {cats.map((c, i) => (
          <div key={c.label}>
            <div className="flex justify-between text-caption"><span>{c.label}</span><span className="font-semibold tabular">{formatVND(c.value)}</span></div>
            <div className="mt-1 h-2 rounded-pill bg-divider">
              <div className="h-full rounded-pill" style={{ width: `${(c.value / max) * 100}%`, background: BAR[i] }} />
            </div>
          </div>
        ))}
      </div>

      <SectionTitle>Mỗi người</SectionTitle>
      <div className="divide-y divide-divider rounded-lg bg-surface px-4 shadow-card">
        {members.map((u) => (
          <MoneyRow key={u.id} user={u} amount={split.shares[u.id] ?? 0}
            note={split.paid[u.id] ? `Đã chi trước ${formatVND(split.paid[u.id])}` : 'Phần của mình'} pill="paid" />
        ))}
      </div>

      <div className="space-y-2 pt-2">
        <Button variant="secondary" loading={sharing} onClick={async () => {
          setSharing(true);
          try { await shareRecapImage(o, split.total, per, cats); } catch { /* user closed the share sheet */ } finally { setSharing(false); }
        }}><Share size={20} />{t('cta.shareRecap')}</Button>
        <Button onClick={() => router.push(`/keo/${cloneKeo(o.id)}`)}>{t('cta.nextKeo')}</Button>
      </div>
    </div>
  );
}

/** K09 Recap. */
export default function RecapPage() {
  const { id } = useParams<{ id: string }>();
  return <KeoShell id={id} title="Tổng kết">{(o) => <RecapBody o={o} />}</KeoShell>;
}
