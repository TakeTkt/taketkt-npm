import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns/format';
import { ar } from 'date-fns/locale/ar';
import { Ticket } from './taketkt-types';
import { convertToDate, isReservation, isWaiting } from './utils';

/**
 * iOS Live Activity for a ticket.
 *
 * The widget runs in an isolated runtime that can't import code or
 * translate, so the app and the API both build its props here. That keeps
 * the Lock Screen, the Dynamic Island and the ticket details screen showing
 * the same words and the same queue position.
 */

export type LiveActivityLocale = 'en' | 'ar';

export type LiveActivityState =
  | 'queue'
  | 'upcoming'
  | 'pending'
  | 'confirmed'
  | 'ready'
  | 'serving'
  | 'done'
  | 'canceled';

/** Everything the widget shows. Strings are already translated. */
export type TicketLiveActivityProps = {
  state: LiveActivityState;
  /** Shown as `#<number>`, like the ticket screen. */
  number: string;
  /** Service name. */
  title: string;
  /** Store or branch name. */
  subtitle: string;
  /** `Waiting` or `Reservation`. */
  badge: string;
  /** Small label above `value`, may be empty. */
  label: string;
  /** The big line: `3 In queue`, `You're next`, `Ready`, a time... */
  value: string;
  /** Short text for the Dynamic Island: `3`, `Ready`, `4:30 PM`. */
  short: string;
  /** Extra line under the value, e.g. the ready message. */
  message: string;
  /** Step labels: registered, ready, serving, completed. */
  steps: string[];
  /** How many steps are done, 1 to 4. */
  step: number;
  /** Card background, accent (bars, badge) and text colors. */
  background: string;
  accent: string;
  text: string;
  rtl: boolean;
};

export type TicketLiveActivityOptions = {
  /** Queue position, the same value the ticket screen shows. */
  position?: number | null;
  locale?: LiveActivityLocale;
  /** IANA time zone used to show a reservation time. */
  timeZone?: string | null;
};

const STRINGS = {
  en: {
    WAITING: 'Waiting',
    RESERVATION: 'Reservation',
    IN_QUEUE: 'In queue',
    YOUR_NEXT: "You're next",
    REGISTERED: 'Registered',
    READY: 'Ready',
    SERVE_NOW: 'Serving now',
    COMPLETED: 'Completed',
    CANCELED: 'Canceled',
    CUSTOMER_DID_NOT_COME: 'You did not come',
    CONFIRMED: 'Confirmed',
    NOT_CONFIRMED: 'Not confirmed',
    UPCOMING: 'Upcoming',
    STARTS_AT: 'Starts at',
    READY_WAITING: 'Your turn is ready, you can come now',
    READY_RESERVATION: 'Your appointment is ready, you can come now',
  },
  ar: {
    WAITING: 'إنتظار',
    RESERVATION: 'حجز',
    IN_QUEUE: 'في الإنتظار',
    YOUR_NEXT: 'أنت التالي',
    REGISTERED: 'مسجل',
    READY: 'جاهز',
    SERVE_NOW: 'في الخدمة الآن',
    COMPLETED: 'مكتملة',
    CANCELED: 'ملغي',
    CUSTOMER_DID_NOT_COME: 'لم تحضر',
    CONFIRMED: 'مؤكد',
    NOT_CONFIRMED: 'غير مؤكد',
    UPCOMING: 'قادم',
    STARTS_AT: 'يبدأ الساعة',
    READY_WAITING: 'دورك الآن جاهز، يمكنك الحضور الآن',
    READY_RESERVATION: 'موعدك الآن جاهز، يمكنك الحضور الآن',
  },
} as const;

// * Same colors as the ticket screen (`ticketColors` in the app).
const COLORS: Record<
  LiveActivityState,
  { background: string; accent: string; text: string }
> = {
  queue: { background: '#FFFFFF', accent: '#E5BE22', text: '#1F2937' },
  ready: { background: '#FFF1B8', accent: '#E5BE22', text: '#1F2937' },
  serving: { background: '#FFFFFF', accent: '#00BF63', text: '#1F2937' },
  done: { background: '#A6E9C9', accent: '#00BF63', text: '#1F2937' },
  canceled: { background: '#FFC4C4', accent: '#FF5757', text: '#1F2937' },
  confirmed: { background: '#FFFFFF', accent: '#5271FF', text: '#1F2937' },
  upcoming: { background: '#FFFFFF', accent: '#5271FF', text: '#1F2937' },
  pending: { background: '#FFFFFF', accent: '#ADB5BD', text: '#1F2937' },
};

/** Where the ticket is, the same order the ticket screen uses. */
export function getLiveActivityState(ticket: Ticket): LiveActivityState {
  if (ticket.customer_did_not_come || ticket.is_canceled) return 'canceled';
  if (ticket.done) return 'done';
  if (ticket.serving_now) return 'serving';
  if (ticket.is_ready) return 'ready';
  if (isReservation(ticket)) {
    if (ticket.require_confirmation) {
      return ticket.is_confirmed ? 'confirmed' : 'pending';
    }
    return 'upcoming';
  }
  return 'queue';
}

/** Done, canceled and no-show tickets end their Live Activity. */
export function isLiveActivityFinished(state: LiveActivityState) {
  return state === 'done' || state === 'canceled';
}

function reservationTime(
  ticket: Ticket,
  locale: LiveActivityLocale,
  timeZone?: string | null,
) {
  if (!isReservation(ticket) || !ticket.from) return '';
  const from = convertToDate(ticket.from);
  const date = timeZone ? new TZDate(from, timeZone) : from;
  return format(date, 'h:mm a', locale === 'ar' ? { locale: ar } : undefined);
}

export function getTicketLiveActivityProps(
  ticket: Ticket,
  { position, locale = 'en', timeZone }: TicketLiveActivityOptions = {},
): TicketLiveActivityProps {
  const t = STRINGS[locale] ?? STRINGS.en;
  const state = getLiveActivityState(ticket);
  const time = reservationTime(ticket, locale, timeZone);
  const queue =
    position == null
      ? ''
      : position <= 0
      ? t.YOUR_NEXT
      : `${position} ${t.IN_QUEUE}`;

  const byState: Record<
    LiveActivityState,
    { label: string; value: string; short: string; step: number }
  > = {
    queue: {
      label: t.WAITING,
      value: queue,
      short: position ? `${position}` : t.YOUR_NEXT,
      step: 1,
    },
    upcoming: { label: t.STARTS_AT, value: time, short: time, step: 1 },
    pending: { label: t.NOT_CONFIRMED, value: time, short: time, step: 1 },
    confirmed: { label: t.CONFIRMED, value: time, short: time, step: 1 },
    ready: { label: '', value: t.READY, short: t.READY, step: 2 },
    serving: { label: '', value: t.SERVE_NOW, short: t.SERVE_NOW, step: 3 },
    done: { label: '', value: t.COMPLETED, short: t.COMPLETED, step: 4 },
    canceled: {
      label: '',
      value: ticket.customer_did_not_come
        ? t.CUSTOMER_DID_NOT_COME
        : t.CANCELED,
      short: t.CANCELED,
      step: 1,
    },
  };

  const names = ticket as Record<string, unknown>;
  const name = (key: string) =>
    String(
      names[`${key}_${locale}`] ||
        names[`${key}_en`] ||
        names[`${key}_ar`] ||
        '',
    );

  return {
    state,
    number: ticket.id ? `${ticket.id}` : '',
    title: name('service_name'),
    subtitle: name('store_name') || name('branch_name'),
    badge: isWaiting(ticket) ? t.WAITING : t.RESERVATION,
    ...byState[state],
    message:
      state === 'ready'
        ? isWaiting(ticket)
          ? t.READY_WAITING
          : t.READY_RESERVATION
        : '',
    steps: [t.REGISTERED, t.READY, t.SERVE_NOW, t.COMPLETED],
    ...COLORS[state],
    rtl: locale === 'ar',
  };
}
