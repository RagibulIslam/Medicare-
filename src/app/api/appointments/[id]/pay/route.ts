import { route, requireUser, oid, HttpError } from '../../../../../lib/api';
import { notify } from '../../../../../lib/notify';
import { dbResult, getSupabase } from '../../../../../lib/db';

// DEV ONLY: simulates a successful payment. Replace with a real gateway (SSLCommerz / bKash / Stripe) before launch.
// The gateway's server-to-server confirmation (webhook) must be what finally sets paymentStatus = 'paid'.
export const POST = route(async (_req, { params }) => {
  const user = await requireUser(['patient']);
  if (process.env.PAYMENT_MODE !== 'mock') throw new HttpError(501, 'Payment gateway is not configured yet');
  const appt = await dbResult(getSupabase().from('appointments').update({ paymentStatus: 'paid' })
    .eq('_id', oid(params.id)).eq('patientId', user.id)
    .in('status', ['pending', 'confirmed']).in('paymentStatus', ['unpaid', 'failed'])
    .select('paymentStatus').maybeSingle());
  if (!appt) throw new HttpError(404, 'No unpaid appointment found');
  await notify(user.id, 'payment', 'Payment received. Thank you.', '/patient/billing');
  return { paymentStatus: appt.paymentStatus };
});
