import 'dotenv/config';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { validateLead } from '../src/validate.js';
import { analyzeLead, fakeAnalysis } from '../src/claude.js';
import { decideAction } from '../src/routing.js';
import { upsertContact, createDeal } from '../src/hubspot.js';

export const app = express();
app.use(express.json({ limit: '50kb' }));

const isDryRun = () => String(process.env.DRY_RUN).toLowerCase() === 'true';

function secretOk(provided) {
  const expected = process.env.WEBHOOK_SECRET;
  if (!expected || typeof provided !== 'string') return false; // fail closed
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

app.post('/api/leads', async (req, res) => {
  if (!secretOk(req.get('x-webhook-secret'))) return res.status(401).json({ ok: false, error: 'unauthorized' });

  const v = validateLead(req.body);
  if (!v.valid) return res.status(400).json({ ok: false, errors: v.errors });

  const dryRun = isDryRun();
  try {
    const analysis = dryRun ? fakeAnalysis(v.lead) : await analyzeLead(v.lead);
    const decision = decideAction(analysis);
    let contactId = null;
    let dealId = null;

    if (decision.action === 'discard') {
      if (dryRun) console.log('[DRY_RUN] would discard lead:', v.lead.email);
    } else if (dryRun) {
      console.log('[DRY_RUN] would write contact:', {
        email: v.lead.email,
        ai_score: analysis.score,
        ai_category: analysis.category,
        tag: decision.tag,
      });
      if (decision.dealCreate) console.log('[DRY_RUN] would create deal:', `${v.lead.company || v.lead.name} - inbound lead`);
    } else {
      contactId = await upsertContact(v.lead, analysis);
      if (decision.dealCreate) dealId = await createDeal(v.lead, contactId);
    }
    res.json({ ok: true, action: decision.action, analysis, contactId, dealId });
  } catch (err) {
    console.error('Lead processing failed:', err.message);
    res.status(502).json({ ok: false, error: 'upstream service error' });
  }
});

app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ ok: false, errors: ['invalid JSON body'] });
  if (err.type === 'entity.too.large') return res.status(413).json({ ok: false, errors: ['body too large'] });
  console.error(err.message);
  res.status(500).json({ ok: false, error: 'internal error' });
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`lead-intake-agent listening on :${port}${isDryRun() ? ' (DRY_RUN)' : ''}`));
}
