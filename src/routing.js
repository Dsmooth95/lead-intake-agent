/**
 * Pure: turn an analysis into a HubSpot action.
 * @returns {{ action: 'hot'|'nurture'|'support'|'partner'|'discard', dealCreate: boolean, tag: string|null }}
 */
export function decideAction(analysis) {
  const { score, category } = analysis;
  if (category === 'spam' || score <= 1) return { action: 'discard', dealCreate: false, tag: null };
  if (category === 'sales' && score >= 4) return { action: 'hot', dealCreate: true, tag: 'hot' };
  if (category === 'support') return { action: 'support', dealCreate: false, tag: 'support' };
  if (category === 'partner') return { action: 'partner', dealCreate: false, tag: 'partner' };
  return { action: 'nurture', dealCreate: false, tag: 'nurture' };
}
