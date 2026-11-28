'use client';
import { useKeo } from '@/store/keo';
import { formatVND } from '@/domain/format';
import { AppHeader } from '@/components/AppHeader';
import { Card, EmptyState } from '@/components/ui';
import { FUND_LIMITS } from '@/mocks/fundCore';

/** Quỹ Nhóm list (reachable from the home grid). */
export default function FundsPage() {
  const me = useKeo((s) => s.currentUserId);
  const funds = useKeo((s) => s.funds);
  const mine = Object.values(funds).filter((f) => f.memberIds.includes(me));
  return (
    <>
      <AppHeader title="Quỹ Nhóm" back="/" />
      <main className="space-y-3 px-4 py-4">
        {mine.length === 0 ? (
          <EmptyState title="Chưa có quỹ nào" body="Tạo quỹ từ một kèo trong Lên Kèo để cả hội góp tiền chung." />
        ) : mine.map((f) => (
          <Card key={f.id} hero={f.open} href={f.outingId ? `/keo/${f.outingId}/fund` : undefined}>
            <p className="text-body-strong">{f.name}</p>
            <p className="mt-1 text-display tabular">{formatVND(f.balance)}</p>
            <p className="text-caption opacity-90">
              {f.memberIds.length} thành viên{f.target ? ` · mục tiêu ${formatVND(f.target)}` : ''}{f.open ? '' : ' · đã đóng'}
            </p>
          </Card>
        ))}
        <p className="pt-2 text-caption text-text-2">
          Mỗi người tạo tối đa {FUND_LIMITS.maxOwnedOpen} quỹ đang mở, mỗi quỹ tối đa {FUND_LIMITS.maxMembers} thành viên và {formatVND(FUND_LIMITS.maxBalance)}. Góp tối thiểu {formatVND(FUND_LIMITS.minContribution)}.
        </p>
      </main>
    </>
  );
}
