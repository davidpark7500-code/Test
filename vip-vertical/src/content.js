// ALL on-screen words, numbers and the narration script live here.
// Edit wording freely; "cue" words must appear in that scene's vo text
// (they time each element to the moment the narrator says them).
window.CONTENT = {
  tempo: 1.17,          // narration speed-up (1 = as generated)
  lead: 0.5,            // silence before the first line (s)
  gap: 0.3,             // pause after each line (s)
  tail: 1.5,            // hold on the last scene (s)
  scenes: [
    { type: 'hook', vo: 'vo1.mp3', bg: 'navy',
      text: "Twenty dollars a month. Here's what it actually gets you.",
      eyebrow: 'LONGEVITY VIP', big: 20, unit: 'a month.', sub: "Here's what it gets you", subCue: "Here's" },

    { type: 'amway', vo: 'vo2.mp3', bg: 'cream',
      text: "Every month you place a hundred-and-fifty-dollar online order, Amway takes forty dollars off, ships it free with priority processing, and adds a free product worth up to fifty dollars. That's up to a hundred dollars back. Up to five times your twenty.",
      eyebrow: 'FROM AMWAY', title: 'Every $150+ online order',
      rows: [
        { value: '$40', label: 'off your order', cue: 'forty' },
        { value: '$10', label: 'free shipping + priority processing', cue: 'ships' },
        { value: '$50', label: 'free product, worth up to $50', cue: 'free product' },
      ],
      total: { pre: 'Up to', value: 100, post: 'back every qualifying month', cue: "That's up to" },
      multiple: { text: 'Up to 5× your $20', cue: 'five times' } },

    { type: 'plus', vo: 'vo3.mp3', bg: 'cream',
      text: "Plus ten dollars off GLP-1 and cellular health support, half off the Valdura Health app, and free GLP-1 and peptide support, with telehealth and pharmacy access, through Amway's new Avellum partnership.",
      eyebrow: 'PLUS', title: 'Health perks built in',
      cards: [
        { value: '$10', label: 'off GLP-1 + Cellular Health Support', cue: 'ten dollars' },
        { value: '50%', label: 'off the Valdura Health App', cue: 'half off' },
        { value: 'FREE', label: 'GLP-1 + peptide support', note: 'Telehealth + pharmacy access · via Avellum', cue: 'and free', hero: true },
      ] },

    { type: 'concierge', vo: 'vo4.mp3', bg: 'navy',
      text: "And from us, every month, no order needed: your Longevity Concierge app, a welcome kit picked for your goal, a personal kickoff call, monthly coaching and challenges, and member events. Holiday celebrations, wellness pop-ups, group workouts. Come to all, or none.",
      eyebrow: 'FROM US · NO ORDER NEEDED', title: 'Your Longevity Concierge',
      rows: [
        { icon: 'phone', label: 'Longevity Concierge app', cue: 'Longevity' },
        { icon: 'gift', label: 'Welcome kit for your goal', cue: 'welcome' },
        { icon: 'call', label: 'Personal kickoff call', cue: 'kickoff' },
        { icon: 'users', label: 'Monthly coaching + challenges', cue: 'monthly' },
        { icon: 'calendar', label: 'Member events', cue: 'member events' },
      ],
      chips: [
        { label: 'Holiday celebrations', cue: 'Holiday' },
        { label: 'Wellness pop-ups', cue: 'wellness' },
        { label: 'Group workouts', cue: 'group workouts' },
      ],
      closer: { text: 'Come to all, or none.', cue: 'Come to all' } },

    { type: 'foryou', vo: 'vo5.mp3', bg: 'cream',
      text: "Whether you want accountability for your health, momentum on your goals, or you just want to support a family business, this membership is for you.",
      title: 'This is for you if you want…',
      items: [
        { icon: 'activity', label: 'Accountability for your health', cue: 'accountability' },
        { icon: 'target', label: 'Momentum on your goals', cue: 'momentum' },
        { icon: 'heart', label: 'To support a family business', cue: 'support' },
      ],
      closer: { text: 'Longevity VIP is for you.', cue: 'this membership' } },

    { type: 'cta', vo: 'vo6.mp3', bg: 'navy',
      text: "There are only one hundred founding spots. New to Amway? Your first month is free. Claim yours at JoinLongevityVIP.com.",
      eyebrow: 'FOUNDING 100', title: 'Only 100 founding spots',
      url: [['Join', 'amber'], ['LongevityVIP', 'white'], ['.com', 'light', 0.66]], urlCue: 'Claim',
      names: 'David & Samantha Park', phone: '816-877-4200',
      free: 'First month FREE', freeSub: 'for new Amway customers', freeCue: 'New' },
  ],
};
