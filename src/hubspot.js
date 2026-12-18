const BASE = 'https://api.hubapi.com';
const MAX_RETRIES = 2;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function hsFetch(path, { method = 'GET', body } = {}) {
  const token = process.env.HUBSPOT_TOKEN;
  if (!token) throw new Error('HUBSPOT_TOKEN is not set');
  const baseDelay = Number(process.env.HUBSPOT_RETRY_DELAY_MS ?? 300);
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(BASE + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) return res.json();
    if ((res.status === 429 || res.status >= 500) && attempt < MAX_RETRIES) {
      await sleep(baseDelay * (attempt + 1));
      continue;
    }
    let msg = '';
    try { msg = (await res.json())?.message || ''; } catch { /* ignore */ }
    // Never include the token or request headers in errors.
    throw new Error(`HubSpot ${method} ${path} failed with status ${res.status}: ${msg}`.trim());
  }
}

export function splitName(name) {
  const parts = name.trim().split(/\s+/);
  return { firstname: parts[0] || '', lastname: parts.slice(1).join(' ') };
}

export async function upsertContact(lead, analysis) {
  const properties = {
    ...splitName(lead.name),
    email: lead.email,
    company: lead.company,
    ai_summary: analysis.summary,
    ai_score: String(analysis.score),
    ai_category: analysis.category,
  };
  const found = await hsFetch('/crm/v3/objects/contacts/search', {
    method: 'POST',
    body: {
      filterGroups: [{ filters: [{ propertyName: 'email', operator: 'EQ', value: lead.email }] }],
      properties: ['email'],
      limit: 1,
    },
  });
  const existing = found.results?.[0];
  if (existing) {
    await hsFetch(`/crm/v3/objects/contacts/${existing.id}`, { method: 'PATCH', body: { properties } });
    return existing.id;
  }
  const created = await hsFetch('/crm/v3/objects/contacts', { method: 'POST', body: { properties } });
  return created.id;
}

export async function createDeal(lead, contactId) {
  const created = await hsFetch('/crm/v3/objects/deals', {
    method: 'POST',
    body: {
      properties: {
        dealname: `${lead.company || lead.name} - inbound lead`,
        dealstage: process.env.HUBSPOT_DEAL_STAGE || 'appointmentscheduled',
      },
      associations: [
        {
          to: { id: contactId },
          types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 3 }],
        },
      ],
    },
  });
  return created.id;
}
