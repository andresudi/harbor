// The radio scene's script. The services and the event are made up: this is a
// local illustration of the kind of question Repo Q&A MCP answers, not real data.

export const EXAMPLE_TRACE = {
  label: 'Example trace',
  question: 'Which service receives this event?',
  event: 'order.paid',
  sender: { id: 'checkout-api', caption: 'Publishes order.paid' },
  receivers: [
    { id: 'invoice-worker', receives: true, caption: 'Receives order.paid' },
    { id: 'email-worker', receives: false, caption: 'Not subscribed' },
  ],
  answer: 'invoice-worker receives order.paid from checkout-api.',
};

export const PULSE_MS = 1600;

/** How far the pulse has travelled along its cable, 0..1. Reduced motion skips the trip. */
export function pulseProgress(elapsedMs, reducedMotion) {
  if (reducedMotion) return 1;
  return Math.min(1, Math.max(0, elapsedMs / PULSE_MS));
}
