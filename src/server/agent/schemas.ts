// Zod schemas shared by the agent route and the client (spec 8.3 rule 4: everything is parsed).
import { z } from 'zod';

const vnd = z.number().int().nonnegative();
const category = z.enum(['cinema', 'food', 'cafe', 'tour', 'flight', 'bus', 'train', 'hotel', 'other']);
const status = z.enum(['draft', 'inviting', 'voting', 'planned', 'booked', 'funding', 'ongoing', 'settling', 'done', 'cancelled']);

/** What the browser sends: a snapshot of the outing (the store lives in the browser in this prototype). */
export const AgentRequest = z.object({
  message: z.string().trim().min(1).max(500),
  me: z.string(),
  history: z.array(z.object({ role: z.enum(['user', 'agent']), text: z.string().max(2000) })).max(16),
  outing: z.object({
    id: z.string(),
    title: z.string(),
    status,
    organiserId: z.string(),
    budgetPerPerson: vnd,
    city: z.string(),
    dateRange: z.object({ from: z.string(), to: z.string() }),
    preferences: z.array(z.string()),
    locked: z.string().optional(),
    confirmed: z.object({ destination: z.boolean(), members: z.boolean(), budget: z.boolean(), dates: z.boolean() }).partial().default({}),
    choices: z.object({ transport: z.string().optional(), hotel: z.string().optional() }).default({}),
    nextPlanSlot: z.enum(['transport', 'hotel']).optional(),
    /** Options on the choice card the user is looking at (ids for choose_option). */
    planOptions: z.array(z.object({ id: z.string(), title: z.string(), category, pricePerPerson: vnd })).max(10).default([]),
    itinerary: z.array(z.object({
      day: z.string(), start: z.string(), title: z.string(), category, estCostPerPerson: vnd, bookable: z.boolean(), booked: z.boolean(),
    })),
    expenses: z.array(z.object({ label: z.string(), amount: vnd, paidBy: z.string(), sharedBy: z.union([z.literal('all'), z.array(z.string())]) })),
  }),
  members: z.array(z.object({ id: z.string(), name: z.string(), hasMoMo: z.boolean(), voted: z.boolean(), contributed: vnd })),
  pollPlaces: z.array(z.object({ id: z.string(), name: z.string(), category, estCostPerPerson: vnd, votes: z.number().int() })),
  slotVotes: z.array(z.object({ slot: z.string(), count: z.number().int() })),
  fund: z.object({ name: z.string(), balance: vnd, target: vnd.optional() }).optional(),
  requests: z.array(z.object({ from: z.string(), to: z.string(), amount: vnd, status: z.enum(['pending', 'paid', 'overdue']) })),
});
export type AgentRequest = z.infer<typeof AgentRequest>;

/**
 * Actions the agent may ask the app to perform. None of them moves money (spec 8.3 rule 1):
 * bookings, contributions and payments only happen from ConfirmSheet.
 */
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const WebPlace = z.object({
  name: z.string().min(2).max(80),
  category,
  estCostPerPerson: vnd.max(1_000_000_000),
  note: z.string().max(140).optional(),
});

export const AgentAction = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('update_outing'),
    title: z.string().min(2).max(60).optional(),
    city: z.string().min(2).max(60).optional(),
    dateFrom: isoDate.optional(),
    dateTo: isoDate.optional(),
    budgetPerPerson: z.number().int().min(10_000).max(1_000_000_000).optional(),
    memberCount: z.number().int().min(2).max(6).optional(),
    preferences: z.array(z.string().max(40)).max(6).optional(),
  }),
  /** Replace the places people vote on, e.g. with places found on the web. Estimates only, never bookable. */
  z.object({ type: z.literal('set_poll_places'), places: z.array(WebPlace).min(2).max(4) }),
  z.object({ type: z.literal('show_invite') }),
  /** Picks a transport / hotel option from the MoMo catalog ('self' = tự túc). Not a payment. */
  z.object({ type: z.literal('choose_option'), slot: z.enum(['transport', 'hotel']), optionId: z.string().min(2).max(80) }),
  z.object({ type: z.literal('open_poll') }),
  z.object({ type: z.literal('suggest_lock') }),
  z.object({ type: z.literal('make_cheaper') }),
  z.object({ type: z.literal('add_cafe') }),
  z.object({ type: z.literal('add_expense'), label: z.string().min(1).max(60), amount: z.number().int().positive().max(50_000_000), paidById: z.string() }),
  z.object({ type: z.literal('send_reminders'), kind: z.enum(['vote', 'fund']) }),
  z.object({ type: z.literal('show_card'), screen: z.enum(['vote', 'plan', 'book', 'fund', 'split', 'recap']) }),
]);
export type AgentAction = z.infer<typeof AgentAction>;

export const WebSourceSchema = z.object({ title: z.string().max(200), url: z.string().url() });

export const AgentResponse = z.object({
  reply: z.string().trim().min(1).max(1500),
  actions: z.array(AgentAction).max(6),
  /** Web pages the answer drew on (shown under the reply). */
  sources: z.array(WebSourceSchema).max(5).default([]),
  model: z.string(),
});
export type AgentResponse = z.infer<typeof AgentResponse>;
