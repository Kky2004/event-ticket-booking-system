import type { ReactElement } from 'react';
import type { Event } from '../../api/types';

/** Props of EventCard. */
export interface EventCardProps {
  event: Event;
  /** Called by the Book button; booking itself arrives in group F5. */
  onBook?: (event: Event) => void;
}

/**
 * One event on the dashboard: category stripe and badge, name, venue, local date and time,
 * price, seats left and a Book button. API text is rendered as plain text only.
 *
 * @param _props - The event and the Book handler.
 * @returns The card.
 */
export function EventCard(_props: EventCardProps): ReactElement {
  throw new Error('Not implemented');
}
