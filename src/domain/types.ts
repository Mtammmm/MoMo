// Spec section 7.1, plus the prototype-only records the mock services keep.
export type UserId = string;
export type VND = number; // integer đồng

export interface User { id: UserId; name: string; avatarUrl?: string; hasMoMo: boolean; phoneMasked?: string; }

export type OutingStatus =
  | 'draft' | 'inviting' | 'voting' | 'planned' | 'funding'
  | 'booked' | 'ongoing' | 'settling' | 'done' | 'cancelled';

export interface Outing {
  id: string; title: string; organiserId: UserId; memberIds: UserId[];
  status: OutingStatus;
  budgetPerPerson: VND; city: string;
  dateRange: { from: string; to: string };          // ISO dates
  preferences: string[];                             // e.g. ['chay', 'không đi khuya']
  lockedSlot?: TimeSlot; lockedPlaceId?: string;
  itinerary: ItineraryItem[];
  fundId?: string;
  expenses: Expense[];
  createdAt: string;
  /** Which basics the organiser actually told us (spec K02 intake). Missing ones are asked, never assumed. */
  confirmed?: Partial<Record<InfoKey, boolean>>;
  /** Planning picks, in order: transport, then where to stay (spec flow: budget + dates → transport → hotel → places). */
  choices?: { transport?: ChosenOption; hotel?: ChosenOption };
}

/** optionId 'self' = tự túc (not booked through MoMo). */
export interface ChosenOption { optionId: string; title: string; category: Category; pricePerPerson: VND; time?: string; }
export type PlanSlot = 'transport' | 'hotel';

export type InfoKey = 'destination' | 'members' | 'budget' | 'dates';

export interface TimeSlot { date: string; part: 'sang' | 'chieu' | 'toi'; }
export interface Availability { outingId: string; userId: UserId; slots: TimeSlot[]; }
export interface PlaceOption { id: string; name: string; imageUrl: string; category: Category; estCostPerPerson: VND; distanceKm?: number; }
export interface PlaceVote { outingId: string; userId: UserId; placeId: string; }

export type Category = 'cinema' | 'food' | 'cafe' | 'tour' | 'flight' | 'bus' | 'train' | 'hotel' | 'other';

export interface ItineraryItem {
  id: string; day: string; start: string; end?: string;
  title: string; category: Category; placeId?: string;
  estCostPerPerson: VND; bookable: boolean; bookingId?: string;
  /** The MoMo option the organiser picked (paid later from the group fund, all at once). */
  optionId?: string;
  /** Where the estimate comes from: MoMo booking catalog, a reference (internet / travel guide), or a rough estimate. */
  estSource?: 'momo' | 'ref' | 'estimate';
  /** Organiser decided not to book this through MoMo. */
  selfArranged?: boolean;
  /** Table held at a restaurant ("Nhờ AI đặt bàn"); no money involved. */
  reservation?: { code: string; partySize: number };
}

/** Recap buckets (spec K09). Not in the spec's Expense type; optional so the spec shape still fits. */
export type ExpenseCategory = 'an_uong' | 've' | 'di_chuyen' | 'khac';

export interface Expense {
  id: string; label: string; amount: VND; paidBy: UserId; sharedBy: UserId[] | 'all';
  weights?: Record<UserId, number>; category?: ExpenseCategory;
}

export interface Transfer { from: UserId; to: UserId; amount: VND; status: 'pending' | 'paid' | 'overdue'; }

// ---- Mock MoMo service records (section 7.2–7.5) ----

export interface BookingOption { id: string; category: Category; title: string; time: string; pricePerPerson: VND; seatsLeft: number; imageUrl: string; }
export interface BookingOptionRecord extends BookingOption { city: string; placeId?: string; }
export interface Hold { holdId: string; optionId: string; partySize: number; total: VND; expiresAt: string; }
export type PaySource = 'wallet' | { fundId: string };
export interface Booking {
  bookingId: string; code: string; optionId: string; outingId: string; itemId: string;
  total: VND; payerId: UserId; source: PaySource;
}

export interface Fund {
  id: string; name: string; ownerId: UserId; memberIds: UserId[];
  target?: VND; balance: VND; open: boolean; outingId?: string;
}
export interface FundTx {
  id: string; fundId: string; kind: 'contribute' | 'pay' | 'refund' | 'withdraw_request';
  userId: UserId; amount: VND; memo: string; at: string; status?: 'pending' | 'approved';
}

export interface PaymentRequest {
  requestId: string; outingId: string; from: UserId; to: UserId; amount: VND; memo: string;
  status: 'pending' | 'paid' | 'overdue'; kind: 'debt' | 'refund'; txId?: string;
}

export interface AppNotification { id: string; userId: UserId; title: string; body: string; deepLink: string; at: string; read: boolean; }

// ---- Chat ----

export type CardKind = 'poll' | 'invite' | 'itinerary' | 'booking' | 'fund' | 'split' | 'recap' | 'transport' | 'hotel';
export type CardAction =
  | { type: 'nav'; href: string }
  | { type: 'say'; text: string }
  | { type: 'invite' }
  | { type: 'propose' }
  | { type: 'lock' }
  | { type: 'choose'; slot: PlanSlot; optionId: string };
export interface AgentCard {
  kind: CardKind; title: string; body: string;
  state: 'default' | 'awaiting' | 'confirmed' | 'failed';
  primary?: { label: string; action: CardAction };
  secondary?: { label: string; action: CardAction };
  /** Choice cards (transport / hotel): one row per option. */
  options?: { id: string; title: string; detail: string; price?: VND; badge?: string; action: CardAction }[];
  chosenId?: string;
}
export interface ChatMsg {
  id: string; role: 'agent' | 'user' | 'system'; text: string; at: string;
  card?: AgentCard; streaming?: boolean; error?: boolean; retryText?: string;
  /** Web pages an AI answer drew on. */
  sources?: { title: string; url: string }[];
}
