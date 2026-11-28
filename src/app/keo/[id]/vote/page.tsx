'use client';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Outing, TimeSlot } from '@/domain/types';
import { useKeo } from '@/store/keo';
import { t } from '@/i18n/vi';
import { daysBetween } from '@/lib/util';
import { errorMessage } from '@/mocks/errors';
import { atLeast, LOCK_QUORUM, lockPlan, remindVotes, slotKey, slotLabel, submitVote, tallyOf, votersOf } from '@/mocks/flow';
import { KeoShell } from '@/components/KeoShell';
import { AvailabilityGrid, PollOption } from '@/components/vote';
import { AvatarStack, Button, ButtonLink, EmptyState, SectionTitle } from '@/components/ui';
import { toast } from '@/components/Toast';

function VoteBody({ o }: { o: Outing }) {
  const router = useRouter();
  const me = useKeo((s) => s.currentUserId);
  const users = useKeo((s) => s.users);
  const av = useKeo((s) => s.availability);
  const votes = useKeo((s) => s.votes);
  const pollIds = useKeo((s) => s.pollPlaces[o.id]);
  const places = useKeo((s) => s.places);

  const mine = av.find((a) => a.outingId === o.id && a.userId === me);
  const myVote = votes.find((v) => v.outingId === o.id && v.userId === me);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [place, setPlace] = useState<string | undefined>();
  const [locking, setLocking] = useState(false);

  // Reset local choices when the demo user changes.
  useEffect(() => {
    setSel(new Set(mine?.slots.map(slotKey) ?? []));
    setPlace(myVote?.placeId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, o.id]);

  if (!atLeast(o, 'voting')) {
    return <EmptyState title="Chưa mở bình chọn" body="Nhắn cho trợ lý để đề xuất giờ và chỗ, rồi mở bình chọn cho cả nhóm."
      action={<ButtonLink href={`/keo/${o.id}`}>Về trò chuyện</ButtonLink>} />;
  }

  const days = daysBetween(o.dateRange.from, o.dateRange.to);
  const others = tallyOf(av.filter((a) => a.userId !== me), votes.filter((v) => v.userId !== me), o.id);
  const heat = new Map(others.slots);
  for (const k of sel) heat.set(k, (heat.get(k) ?? 0) + 1);
  const placeCounts = new Map(others.places);
  if (place) placeCounts.set(place, (placeCounts.get(place) ?? 0) + 1);
  const leading = [...placeCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

  const voters = votersOf(av, votes, o.id);
  const total = o.memberIds.length;
  const members = o.memberIds.map((u) => users[u]).filter(Boolean);
  const locked = Boolean(o.lockedSlot);
  const lockedPlace = o.lockedPlaceId ? places[o.lockedPlaceId] : undefined;

  const toggle = (k: string) => setSel((s) => {
    const n = new Set(s);
    if (n.has(k)) n.delete(k); else n.add(k);
    return n;
  });

  return (
    <div>
      {locked && o.lockedSlot && (
        <div className="mb-4 rounded-lg bg-success-soft px-4 py-3 text-body text-success-ink" role="status">
          Đã chốt: <b>{slotLabel(o.lockedSlot)}</b> tại <b>{lockedPlace?.name}</b>
        </div>
      )}
      <SectionTitle>Bạn rảnh lúc nào?</SectionTitle>
      <AvailabilityGrid days={days} mine={sel} heat={heat} total={total} onToggle={toggle} locked={locked}
        lockedKey={o.lockedSlot ? slotKey(o.lockedSlot) : undefined} />

      <SectionTitle>Chọn chỗ</SectionTitle>
      <div className="space-y-3">
        {(pollIds ?? []).map((pid) => {
          const p = places[pid];
          if (!p) return null;
          const voterUsers = votes.filter((v) => v.outingId === o.id && v.placeId === pid && v.userId !== me).map((v) => users[v.userId]).filter(Boolean);
          if (place === pid && users[me]) voterUsers.push(users[me]);
          return (
            <PollOption key={pid} place={p} count={placeCounts.get(pid) ?? 0} total={total} voters={voterUsers}
              selected={place === pid} leading={leading === pid} locked={locked} chosen={o.lockedPlaceId === pid}
              onSelect={() => setPlace(pid)} />
          );
        })}
      </div>

      <SectionTitle>Ai đã vote</SectionTitle>
      <div className="flex items-center gap-3 rounded-lg bg-surface p-3 shadow-card">
        <AvatarStack users={members} size={32} max={6} statusOf={(u) => (voters.includes(u.id) ? 'done' : 'pending')} />
        <p className="text-body"><b>{voters.length}/{total}</b> người đã vote</p>
      </div>

      <div className="h-4" />
      <VoteActions o={o} sel={sel} place={place} onLock={async () => {
        setLocking(true);
        try {
          await lockPlan(o.id);
          router.push(`/keo/${o.id}/plan`);
        } catch (e) { toast(errorMessage(e), 'error'); } finally { setLocking(false); }
      }} locking={locking} quorum={voters.length / total >= LOCK_QUORUM} />
    </div>
  );
}

function VoteActions({ o, sel, place, onLock, locking, quorum }: {
  o: Outing; sel: Set<string>; place?: string; onLock: () => void; locking: boolean; quorum: boolean;
}) {
  const me = useKeo((s) => s.currentUserId);
  const isOrganiser = me === o.organiserId;
  if (o.lockedSlot) return <ButtonLink href={`/keo/${o.id}/plan`}>Xem lịch trình</ButtonLink>;
  const slots: TimeSlot[] = [...sel].map((k) => { const [date, part] = k.split('|'); return { date, part: part as TimeSlot['part'] }; });
  return (
    <div className="sticky bottom-0 -mx-4 space-y-2 border-t border-border bg-surface px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
      <Button disabled={!slots.length && !place} onClick={() => { submitVote(o.id, me, slots, place); toast('Đã gửi lựa chọn', 'success'); }}>
        {t('cta.submitVote')}
      </Button>
      {isOrganiser && (
        <div className="flex gap-2">
          <Button size="md" variant="secondary" className="flex-1 whitespace-nowrap !px-2 !text-[14px]" onClick={() => {
            const r = remindVotes(o.id);
            toast(r.sent ? `Đã nhắc ${r.sent} người` : r.skipped ? 'Bạn vừa nhắc rồi, 12 giờ sau mới nhắc lại được' : 'Mọi người đều vote rồi');
          }}>{t('cta.remindVote')}</Button>
          <Button size="md" className="flex-1" disabled={!quorum} loading={locking} onClick={onLock}
            title={quorum ? undefined : `Cần ít nhất ${Math.round(LOCK_QUORUM * 100)}% thành viên vote`}>
            {t('cta.lockPlan')}
          </Button>
        </div>
      )}
      {isOrganiser && !quorum && <p className="text-center text-micro text-text-2">Cần ít nhất {Math.round(LOCK_QUORUM * 100)}% thành viên vote để chốt.</p>}
    </div>
  );
}

/** K04 Vote. */
export default function VotePage() {
  const { id } = useParams<{ id: string }>();
  return <KeoShell id={id} title="Bình chọn">{(o) => <VoteBody o={o} />}</KeoShell>;
}
