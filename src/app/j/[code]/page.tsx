'use client';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useKeo, nameOf } from '@/store/keo';
import { t } from '@/i18n/vi';
import { formatRange } from '@/lib/util';
import { joinWithName } from '@/mocks/flow';
import { AppHeader } from '@/components/AppHeader';
import { AvatarStack, Button, ButtonLink, EmptyState } from '@/components/ui';

/** K10 Member join: no login, just a name. Invite code = outing id in the prototype. */
export default function JoinPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const o = useKeo((s) => s.outings[code]);
  const users = useKeo((s) => s.users);
  const [name, setName] = useState('');

  if (!o || o.status === 'cancelled') {
    return (
      <>
        <AppHeader title="Lời mời" />
        <EmptyState title="Link mời không còn hiệu lực" body="Kèo này đã huỷ hoặc link bị sai. Hỏi lại người rủ bạn nha."
          action={<ButtonLink href="/">Về trang chủ</ButtonLink>} />
      </>
    );
  }

  const members = o.memberIds.map((u) => users[u]).filter(Boolean);
  return (
    <div className="flex min-h-dvh flex-col bg-surface sm:min-h-[844px]">
      <AppHeader title="Lời mời đi chơi" showBadge />
      <main className="flex-1 px-4 py-6">
        <div className="banknote rounded-lg p-5 text-white shadow-card">
          <p className="text-caption opacity-90">{nameOf(o.organiserId)} rủ bạn đi</p>
          <h1 className="mt-1 text-title-1">“{o.title}”</h1>
          <p className="mt-1 text-caption opacity-90">{formatRange(o.dateRange.from, o.dateRange.to)} · {o.city}</p>
          <div className="mt-4 flex items-center gap-2"><AvatarStack users={members} max={5} /><span className="text-caption">{members.length} người</span></div>
        </div>
        <p className="mt-4 rounded-md bg-info-soft px-3 py-2 text-caption text-info-ink">{t('join.banner')}</p>
        <form className="mt-6 space-y-3" onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          joinWithName(o.id, name);
          router.push(`/keo/${o.id}/vote`);
        }}>
          <label htmlFor="name" className="text-body-strong">Tên của bạn</label>
          <input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoComplete="given-name"
            placeholder="Ví dụ: Hà" className="h-12 w-full rounded-md border border-border px-3 text-body" />
          <Button type="submit" disabled={!name.trim()}>Vào vote</Button>
        </form>
        <p className="mt-3 text-center text-micro text-text-2">Gõ “Hà” hoặc “Tú” để vote thay một thành viên chưa vote trong demo.</p>
      </main>
    </div>
  );
}
