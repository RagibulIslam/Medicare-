import { route, body, requireUser, track } from '../../../../lib/api';
import { triageSchema } from '../../../../validators/schemas';
import { RED_FLAGS, emergencyMessage, signTriageToken } from '../../../../lib/triage';

export const GET = route(async () => ({ redFlags: RED_FLAGS })); // lets the UI render the checklist

export const POST = route(async (req) => {
  const user = await requireUser(['patient']);
  const { acknowledged, redFlags = [] } = await body(req, triageSchema);

  if (redFlags.length > 0) {
    track(req, user, 'triage.emergency_redirect', 'Triage'); // we do not store which symptoms were ticked
    return { passed: false, emergency: true, message: emergencyMessage(), emergencyNumber: process.env.EMERGENCY_NUMBER || '999' };
  }
  if (!acknowledged) {
    return { passed: false, emergency: false, message: 'Please confirm that this is not an emergency to continue.' };
  }
  const { token, expiresInSec } = signTriageToken(user.id);
  return { passed: true, emergency: false, triageToken: token, expiresInSec };
});
