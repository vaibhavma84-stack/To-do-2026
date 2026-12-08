// Built-in checklists. They are starting points: everything here can be edited,
// renamed or deleted in the app, and new ones added.

const ARRIVAL = [
  'ETA confirmed with agent and pilot station',
  'Pre-arrival notifications sent (port, agent, authorities)',
  'Pilot booked and boarding arrangement rigged',
  'Charts and publications corrected for the port',
  'Passage plan made berth to berth',
  'Pre-arrival tests done (steering gear, engines, communications)',
  'Mooring stations ready and equipment checked',
  'Crew list, stores list and declarations ready',
  'Waste and garbage notification sent',
  'Ballast water reporting form ready',
  'ISPS: security level confirmed, gangway watch arranged',
  'BWRB, GRB and DLB entries up to date',
];

export const BUILT_IN_TEMPLATES = [
  { title: 'Arrival', items: ARRIVAL },
  {
    title: 'Arrival Immingham',
    items: [
      ...ARRIVAL,
      'Humber pilotage and VTS reporting arrangements checked',
      'Local port rules and berth requirements checked',
      'Add your own Immingham items here',
    ],
  },
  {
    title: 'Departure',
    items: [
      'All crew on board',
      'Stability, drafts and trim checked',
      'Cargo documents on board',
      'Passage plan ready',
      'Pre-departure tests done (steering gear, engines, communications)',
      'Pilot booked',
      'Port clearance received',
      'Moorings singled up on order',
      'Sea watches set',
      'DLB entries made',
    ],
  },
  {
    title: 'Bunkering',
    items: [
      'Bunker plan and tank soundings done',
      'Bunkering checklist agreed with barge',
      'Scuppers plugged, SOPEP gear ready',
      'Communication and stop signal agreed',
      'Samples taken and labelled',
      'Final soundings and quantity confirmed',
      'BDN received and signed',
      'Oil Record Book entry made',
    ],
  },
  {
    title: 'Cargo Operations',
    items: [
      'Cargo plan approved',
      'Ship/shore safety checklist completed',
      'Holds/tanks inspected and ready',
      'Stability checked at each stage',
      'Draft surveys done',
      'Cargo documents checked and signed',
      'Deck log entries made',
    ],
  },
  {
    title: 'Joining Ship',
    items: [
      'Passport, CDC and certificates packed',
      'Visa and travel tickets checked',
      'Medical certificate valid',
      'Handover notes received',
      'Familiarisation done',
      'Safety equipment and muster station checked',
    ],
  },
  {
    title: 'Signing Off',
    items: [
      'Handover notes written',
      'Handover to relief done',
      'Records and books up to date',
      'Wages account settled',
      'Sea service / discharge book signed',
      'Travel arranged',
    ],
  },
  {
    title: 'Travel Packing',
    items: ['Passport and documents', 'Tickets', 'Phone and charger', 'Medicines', 'Clothes', 'Toiletries', 'Cash and cards'],
  },
];

const words = (s) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);

// The checklist a to-do title asks for: every word of the checklist's name appears in
// the title. "arrival immingham" picks "Arrival Immingham" over plain "Arrival".
export function matchTemplate(title, templates) {
  const have = new Set(words(title));
  let best = null;
  let bestLen = 0;
  for (const t of templates) {
    const need = words(t.title);
    if (need.length && need.every((w) => have.has(w)) && need.length > bestLen) { best = t; bestLen = need.length; }
  }
  return best;
}
