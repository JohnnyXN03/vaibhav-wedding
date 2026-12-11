// Edit event text and times here. The venue is in src/data/outro.ts: it is shown once, on the
// back of the poster (and in the PDF), never on the scrolls, which have no room for it on a
// 360px phone.
//
// Each day becomes one scroll. Fields:
//   dayName  – shown small and spaced out at the top (e.g. TUESDAY)
//   date     – the large line under it
//   intro    – optional italic line under the ornament; leave out to hide
//   events   – in order. `size` (optional) is the event name's size in px on a 340px-wide
//              scroll (default 19); it scales with the scroll.

export interface WeddingEvent {
  name: string;
  hindi: string;
  time: string;
  size?: number;
}

export interface WeddingDay {
  dayName: string;
  date: string;
  intro?: string;
  events: WeddingEvent[];
}

export const days: WeddingDay[] = [
  {
    dayName: 'Tuesday',
    date: '26 January 2027',
    intro: 'The celebrations begin',
    events: [
      { name: 'Mehendi', hindi: 'मेहंदी', time: 'From 12:30 PM onwards', size: 24 },
    ],
  },
  {
    dayName: 'Wednesday',
    date: '27 January 2027',
    events: [
      { name: 'Tilak Shagun', hindi: 'तिलक शगुन', time: '3:15 PM' },
      { name: 'Ganpati Pujan', hindi: 'गणपति पूजन', time: '5:15 PM' },
      { name: 'Sangeet & Dinner', hindi: 'संगीत व भोज', time: '7:00 PM' },
    ],
  },
  {
    dayName: 'Thursday',
    date: '28 January 2027',
    events: [
      { name: 'Navagraha Pujan', hindi: 'नवग्रह पूजन', time: '9:00 AM' },
      { name: 'Haldi', hindi: 'हल्दी', time: '11:00 AM' },
      { name: 'Sehra Bandi', hindi: 'सेहरा बंदी', time: '7:00 PM' },
      { name: 'Dinner', hindi: 'भोज', time: '8:30 PM' },
      { name: 'Pheras', hindi: 'फेरे', time: 'At midnight', size: 25 },
    ],
  },
];
