// Static data: muscle groups, equipment, exercise library, split templates
// and the initial import of the Apple Notes sessions.

export const MUSCLES = [
  'Brust', 'Rücken', 'Schultern', 'Bizeps', 'Trizeps', 'Unterarme',
  'Quadrizeps', 'Beinbeuger', 'Gesäß', 'Waden', 'Bauch',
];

export const EQUIPMENT = ['Langhantel', 'Kurzhantel', 'Kabel', 'Maschine', 'Körpergewicht', 'Sonstiges'];

// [name, muscles, equipment, perSide]
const L = (name, muscles, equipment, perSide = false) => ({ name, muscles, equipment, perSide });

export const LIBRARY = [
  // Brust
  L('Bankdrücken LH', ['Brust', 'Trizeps', 'Schultern'], 'Langhantel'),
  L('KH Bankdrücken', ['Brust', 'Trizeps'], 'Kurzhantel', true),
  L('LH Schrägbankdrücken', ['Brust', 'Schultern', 'Trizeps'], 'Langhantel'),
  L('KH Schrägbankdrücken', ['Brust', 'Schultern'], 'Kurzhantel', true),
  L('Brustpresse Maschine', ['Brust', 'Trizeps'], 'Maschine'),
  L('Butterfly Maschine', ['Brust'], 'Maschine'),
  L('Butterfly KH', ['Brust'], 'Kurzhantel', true),
  L('Cable Crossover', ['Brust'], 'Kabel'),
  L('Dips', ['Brust', 'Trizeps'], 'Körpergewicht'),
  L('Liegestütze', ['Brust', 'Trizeps'], 'Körpergewicht'),
  // Rücken
  L('Klimmzüge', ['Rücken', 'Bizeps'], 'Körpergewicht'),
  L('Latzug', ['Rücken', 'Bizeps'], 'Kabel'),
  L('Rudern eng', ['Rücken', 'Bizeps'], 'Kabel'),
  L('T-Bar Rudern', ['Rücken'], 'Langhantel'),
  L('LH Rudern', ['Rücken', 'Bizeps'], 'Langhantel'),
  L('KH Rudern einarmig', ['Rücken'], 'Kurzhantel', true),
  L('Maschinenrudern oben', ['Rücken', 'Schultern'], 'Maschine'),
  L('Maschinenrudern', ['Rücken'], 'Maschine'),
  L('Kreuzheben', ['Rücken', 'Beinbeuger', 'Gesäß'], 'Langhantel'),
  L('Pullover Kabel', ['Rücken'], 'Kabel'),
  // Schultern
  L('KH Schulterdrücken', ['Schultern', 'Trizeps'], 'Kurzhantel', true),
  L('Military Press', ['Schultern', 'Trizeps'], 'Langhantel'),
  L('Schulterpresse Maschine', ['Schultern', 'Trizeps'], 'Maschine'),
  L('Seitheben', ['Schultern'], 'Kurzhantel', true),
  L('Seitheben Kabel', ['Schultern'], 'Kabel'),
  L('Face Pulls', ['Schultern', 'Rücken'], 'Kabel'),
  L('Reverse Butterfly', ['Schultern', 'Rücken'], 'Maschine'),
  // Arme
  L('KH Curls', ['Bizeps'], 'Kurzhantel', true),
  L('Hammer Curls', ['Bizeps', 'Unterarme'], 'Kurzhantel', true),
  L('SZ Curls', ['Bizeps'], 'Langhantel'),
  L('Bizeps Curl Kabel', ['Bizeps'], 'Kabel'),
  L('Trizeps Pushdown Kabel', ['Trizeps'], 'Kabel'),
  L('Overhead Trizeps Kabel', ['Trizeps'], 'Kabel'),
  L('Skullcrusher', ['Trizeps'], 'Langhantel'),
  // Beine
  L('Kniebeuge', ['Quadrizeps', 'Gesäß'], 'Langhantel'),
  L('Hackenschmidt', ['Quadrizeps', 'Gesäß'], 'Maschine'),
  L('Beinpresse', ['Quadrizeps', 'Gesäß'], 'Maschine'),
  L('Split Squats KH', ['Quadrizeps', 'Gesäß'], 'Kurzhantel', true),
  L('Ausfallschritte KH', ['Quadrizeps', 'Gesäß'], 'Kurzhantel', true),
  L('Leg Extension', ['Quadrizeps'], 'Maschine'),
  L('Ham Curl liegend', ['Beinbeuger'], 'Maschine'),
  L('Ham Curl sitzend', ['Beinbeuger'], 'Maschine'),
  L('Rumänisches Kreuzheben', ['Beinbeuger', 'Gesäß', 'Rücken'], 'Langhantel'),
  L('Hip Thrust', ['Gesäß', 'Beinbeuger'], 'Langhantel'),
  L('Adduktoren Maschine', ['Quadrizeps'], 'Maschine'),
  L('Wadenheben stehend', ['Waden'], 'Maschine'),
  L('Wadenheben sitzend', ['Waden'], 'Maschine'),
  // Bauch
  L('Crunches Kabel', ['Bauch'], 'Kabel'),
  L('Beinheben hängend', ['Bauch'], 'Körpergewicht'),
];

// ---------- split templates ----------
// Every split is a rotation: you can train as often as you want,
// the app simply suggests the next day in the order below.
const D = (name, items) => ({ name, items });

const UPPER_A = ['LH Schrägbankdrücken', 'Latzug', 'KH Schulterdrücken', 'Rudern eng', 'Seitheben', 'KH Curls', 'Trizeps Pushdown Kabel'];
const UPPER_B = ['Bankdrücken LH', 'Klimmzüge', 'Butterfly Maschine', 'T-Bar Rudern', 'Face Pulls', 'Hammer Curls', 'Skullcrusher'];
const LOWER_A = ['Kniebeuge', 'Ham Curl liegend', 'Leg Extension', 'Rumänisches Kreuzheben', 'Wadenheben stehend'];
const LOWER_B = ['Hackenschmidt', 'Ham Curl sitzend', 'Split Squats KH', 'Hip Thrust', 'Wadenheben sitzend'];
const PUSH = ['Bankdrücken LH', 'KH Schrägbankdrücken', 'KH Schulterdrücken', 'Seitheben', 'Butterfly Maschine', 'Trizeps Pushdown Kabel'];
const PULL = ['Klimmzüge', 'LH Rudern', 'Latzug', 'Face Pulls', 'KH Curls', 'Hammer Curls'];
const LEGS = ['Kniebeuge', 'Rumänisches Kreuzheben', 'Beinpresse', 'Ham Curl sitzend', 'Leg Extension', 'Wadenheben stehend'];

export const TEMPLATES = [
  { id: 'fb2', name: 'Ganzkörper (2 Tage)', desc: 'Ideal bei 2–3 Einheiten pro Woche.', days: [
    D('Ganzkörper A', ['Kniebeuge', 'Bankdrücken LH', 'LH Rudern', 'KH Schulterdrücken', 'Ham Curl sitzend', 'KH Curls']),
    D('Ganzkörper B', ['Rumänisches Kreuzheben', 'LH Schrägbankdrücken', 'Klimmzüge', 'Seitheben', 'Beinpresse', 'Trizeps Pushdown Kabel']),
  ] },
  { id: 'fb3', name: 'Ganzkörper (3 Tage)', desc: 'Drei abwechselnde Ganzkörper-Tage.', days: [
    D('Ganzkörper A', ['Kniebeuge', 'Bankdrücken LH', 'LH Rudern', 'Seitheben', 'KH Curls']),
    D('Ganzkörper B', ['Kreuzheben', 'KH Schulterdrücken', 'Latzug', 'Leg Extension', 'Trizeps Pushdown Kabel']),
    D('Ganzkörper C', ['Beinpresse', 'LH Schrägbankdrücken', 'Klimmzüge', 'Ham Curl liegend', 'Face Pulls']),
  ] },
  { id: 'ul', name: 'Upper / Lower', desc: 'Oberkörper und Unterkörper im Wechsel – 2× bis 6× pro Woche.', days: [
    D('Upper A', UPPER_A), D('Lower A', LOWER_A), D('Upper B', UPPER_B), D('Lower B', LOWER_B),
  ] },
  { id: 'ppl', name: 'Push / Pull / Legs', desc: 'Drücken, Ziehen, Beine – 3× oder 6× pro Woche.', days: [
    D('Push', PUSH), D('Pull', PULL), D('Beine', LEGS),
  ] },
  { id: 'pplul', name: 'PPL + Upper / Lower', desc: 'Fünf Tage: PPL plus Upper und Lower.', days: [
    D('Push', PUSH), D('Pull', PULL), D('Beine', LEGS), D('Upper', UPPER_B), D('Lower', LOWER_B),
  ] },
  { id: 'tl', name: 'Torso / Limbs', desc: 'Rumpf (Brust, Rücken, Schultern) und Gliedmaßen (Arme, Beine).', days: [
    D('Torso A', ['Bankdrücken LH', 'LH Rudern', 'KH Schulterdrücken', 'Latzug', 'Seitheben']),
    D('Limbs A', ['Kniebeuge', 'Ham Curl liegend', 'KH Curls', 'Trizeps Pushdown Kabel', 'Wadenheben stehend']),
    D('Torso B', ['LH Schrägbankdrücken', 'Klimmzüge', 'Butterfly Maschine', 'T-Bar Rudern', 'Face Pulls']),
    D('Limbs B', ['Rumänisches Kreuzheben', 'Leg Extension', 'Hammer Curls', 'Skullcrusher', 'Wadenheben sitzend']),
  ] },
  { id: 'arnold', name: 'Arnold Split', desc: 'Brust & Rücken, Schultern & Arme, Beine.', days: [
    D('Brust & Rücken', ['Bankdrücken LH', 'Klimmzüge', 'LH Schrägbankdrücken', 'LH Rudern', 'Butterfly KH', 'Pullover Kabel']),
    D('Schultern & Arme', ['Military Press', 'Seitheben', 'Reverse Butterfly', 'SZ Curls', 'Skullcrusher', 'Hammer Curls']),
    D('Beine', LEGS),
  ] },
  { id: 'bro', name: 'Bro Split', desc: 'Ein Muskel pro Tag, fünf Tage.', days: [
    D('Brust', ['Bankdrücken LH', 'KH Schrägbankdrücken', 'Butterfly Maschine', 'Dips']),
    D('Rücken', ['Klimmzüge', 'LH Rudern', 'Latzug', 'Rudern eng']),
    D('Schultern', ['KH Schulterdrücken', 'Seitheben', 'Face Pulls', 'Reverse Butterfly']),
    D('Beine', LEGS),
    D('Arme', ['SZ Curls', 'Skullcrusher', 'Hammer Curls', 'Trizeps Pushdown Kabel', 'Bizeps Curl Kabel']),
  ] },
  { id: 'pp', name: 'Push / Pull', desc: 'Drücken und Ziehen im Wechsel, Beine verteilt.', days: [
    D('Push A', ['Bankdrücken LH', 'Kniebeuge', 'KH Schulterdrücken', 'Leg Extension', 'Trizeps Pushdown Kabel']),
    D('Pull A', ['Kreuzheben', 'Klimmzüge', 'Rudern eng', 'Ham Curl sitzend', 'KH Curls']),
    D('Push B', ['LH Schrägbankdrücken', 'Beinpresse', 'Seitheben', 'Butterfly Maschine', 'Skullcrusher']),
    D('Pull B', ['Rumänisches Kreuzheben', 'Latzug', 'T-Bar Rudern', 'Face Pulls', 'Hammer Curls']),
  ] },
  { id: 'custom', name: 'Eigener Split', desc: 'Leer starten und alles selbst festlegen.', days: [D('Tag 1', [])] },
];

// ---------- initial import (Apple Notes, last three sessions) ----------
// weight in kg (per dumbbell for KH), null = bodyweight
const S = (w, ...reps) => reps.map((r) => ({ weight: w, reps: r }));

export const SEED = {
  split: {
    name: 'Upper / Lower',
    days: [
      { name: 'Upper A', items: ['Seitheben', 'KH Schrägbankdrücken', 'Butterfly Maschine', 'Latzug', 'Rudern eng', 'Bizeps Curl Kabel', 'Trizeps Pushdown Kabel'] },
      { name: 'Lower A', items: ['Ham Curl liegend', 'Hackenschmidt', 'Split Squats KH', 'Leg Extension', 'Ham Curl sitzend'] },
      { name: 'Upper B', items: ['Klimmzüge', 'Dips', 'LH Schrägbankdrücken', 'T-Bar Rudern', 'Butterfly KH', 'Maschinenrudern oben', 'Skullcrusher', 'KH Curls'] },
      { name: 'Lower B', items: ['Ham Curl liegend', 'Hackenschmidt', 'Split Squats KH', 'Leg Extension', 'Ham Curl sitzend'] },
    ],
  },
  workouts: [
    { date: '2026-11-29T18:00:00', day: 'Upper A', duration: 70, exercises: [
      ['Seitheben', S(15, 14, 13)],
      ['KH Schrägbankdrücken', S(24, 6, 5)],
      ['Butterfly Maschine', S(61, 5, 6)],
      ['Latzug', S(70, 7, 6)],
      ['Rudern eng', S(65, 7, 6)],
      ['Bizeps Curl Kabel', S(35, 9)],
      ['Trizeps Pushdown Kabel', S(60, 7, 6)],
    ] },
    { date: '2026-11-30T18:00:00', day: 'Lower A', duration: 60, exercises: [
      ['Ham Curl liegend', [{ weight: 85, reps: 4 }, { weight: 75, reps: 5 }]],
      ['Hackenschmidt', S(90, 7, 6)],
      ['Split Squats KH', S(22, 10, 8)],
      ['Leg Extension', S(75, 6, 5)],
      ['Ham Curl sitzend', S(75, 9, 7)],
    ] },
    { date: '2026-12-01T12:00:00', day: 'Upper B', duration: 75, exercises: [
      ['Klimmzüge', S(null, 5, 5, 3)],
      ['Dips', S(null, 5, 9, 7)],
      ['LH Schrägbankdrücken', S(60, 6, 5)],
      ['T-Bar Rudern', S(40, 7, 6)],
      ['Butterfly KH', S(12, 10)],
      ['Maschinenrudern oben', S(30, 9, 6)],
      ['Skullcrusher', S(20, 7, 8)],
      ['KH Curls', S(16, 18, 12)],
    ] },
  ],
};
