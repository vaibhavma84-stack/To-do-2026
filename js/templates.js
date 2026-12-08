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

// From "GAS - 02 Pre-Operations / Arrival Checks for Cargo Readiness" (items chosen by the
// Chief Officer). portCall: added to each port call's to-dos, `days` from the arrival date.
const CARGO_BEFORE = [
  'Test ESD system / closing times of manifold valves (max 30 secs) / other cargo system valves',
  'Fixed gas detection system: verify record of monthly calibrations and weekly checks',
  'Try out cargo pumps before arrival at every discharge port. Megger test cargo pumps before discharging (and before loading if submersible pumps are fitted)',
  'Verify ballast treatment and pumping system working in order',
  'Test all cargo-related alarms. No alarms to be reposed/inhibited without Master\'s permission (enter in deck log)',
  'Check condition of mesh and securing/strengthening plates if manifold strainer is required. Take photos confirming cleanliness and condition',
  'Drain vent mast',
  'Top up IG in hold spaces to about 10 kPa(g) if necessary (record O2 and hold pressure)',
  'Enough paper in alarm monitors, loading computer printers, temperature and pressure recorders. Mark start and stop of cargo operations on them',
  'Remove grease/oil stains, jute and rags from deck, especially below winches and save-alls',
  'Fit reducers and mark manifolds as per cargo plan',
  'Master: pre-arrival Ship-Shore Safety Checklist parts 1A and 1B exchanged with terminal',
  'Master: re-check cargo figures. Meeting held on the cargo plan',
  'Master: photos of manifold strainer before and after operation',
  'BWRB',
  'DLB',
  'GRB',
  'Last port documents ready',
  'Port log updated',
  'Pre-arrivals entry in DLB',
  'Arrival condition on display on bridge',
  'RAs printed and filed',
  'TSR',
  'Calculations sheet ready',
  'Cargo cooled as per requirement',
];

const CARGO_ON = [
  'Change over seawater discharge from LPG condensers to port or stbd side, if required',
  'Tide times/heights placed in the CCR',
  'Display correct cargo data sheets, warning notices, etc.',
  'Drip trays under manifold dry. Soap solution, adhesive tape and spare gaskets ready',
  'N2, methanol, ESD and cargo drain hoses ready, and FW hoses if required',
  'Remove canvas covers over gauges, deep well pump, booster pumps. Open cargo pump control box covers if discharging',
  'Plug scuppers and save-alls as per terminal. Blank unused pipes. Reconfirm with terminal at berth',
  'AC to partial recirculation. Shut W/T doors and openings. Offshore side doors only',
  'Prepare accommodation for expected visitors',
  'Before cargo ops: vent masts and deck spray line drain valves shut',
  'Before cargo ops: open all main deck ESD box doors for ESD activation',
  'Before cargo ops: remove side-lowering lifeboat charging plugs',
  'Before cargo ops: portable hydraulic pump ready near manifold',
  'Before cargo ops: blind flanges on unused manifolds fitted securely, at least 3 free threads on each bolt',
  'Before cargo ops: confirm all cargo alarms are active',
  'Before cargo ops: cargo tank high-level alarms to harbour mode, time delay to zero, entered in deck log',
  'Before cargo ops: initial line-up entered in port log (valves, who operated, who double-checked). Mimic diagram marked for different grades',
  'Before cargo ops: deck spray key to Auto (ESD-linked) mode after testing shore ESD connection',
  'Before cargo ops: start pressure/temperature recorder',
  'Before cargo ops (load port only): MARVS to harbour setting, displayed on valve and in CCR, entered in deck log',
  'MARVS settings entry in DLB',
  'SSSCL',
  'Cargo heater running',
  'Drafts checked and verified',
  'Green light for discharging',
];

// Items added to keyed built-ins after they were first released, by revision. Phones that
// already have those checklists get these items added once; an item you deleted earlier
// stays deleted.
export const BUILT_IN_ADDED = {
  2: {
    'cargo-before': ['Arrival condition on display on bridge', 'RAs printed and filed', 'TSR', 'Calculations sheet ready', 'Cargo cooled as per requirement'],
    'cargo-on': ['Cargo heater running', 'Drafts checked and verified', 'Green light for discharging'],
  },
};
export const BUILT_IN_REV = Math.max(1, ...Object.keys(BUILT_IN_ADDED).map(Number));

// Built-ins with a key were added after the first ones, so phones that already have
// checklists get them once too.
export const BUILT_IN_TEMPLATES = [
  { key: 'cargo-before', title: 'Cargo Readiness – Before Arrival', items: CARGO_BEFORE, portCall: { to: 'arrival', days: -1 } },
  { key: 'cargo-on', title: 'Cargo Readiness – On Arrival', items: CARGO_ON, portCall: { to: 'arrival', days: 0 } },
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
