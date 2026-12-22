// All hero copy lives here, apart from layout. Texts come from the client's
// English site texts (02_Testi/English/index.md) and CLAUDE.md facts.
export const content = {
  nav: [
    { name: "About us", href: "#about" },
    { name: "What we do", href: "#products" },
    { name: "Certifications", href: "#certifications" },
    { name: "Showroom", href: "#showroom" },
    { name: "Contact", href: "#contact" },
  ],
  menu: { open: "Menu", close: "Close" },
  loading: "Loading",
  scrollHint: "Scroll",

  chapter1: {
    eyebrow: "Your global partner",
    headline: ["Tailored solutions", "for safety and", "corporate identity"], // one entry per line on screen
    quote: "We learned how to manage risk.",
    lead: "And from there, we built everything else.",
    attribution: "Giammarco Boni",
    body: "Our daily commitment to workplace safety for professionals.",
    cta: "Explore what we do", // placeholder label, confirm with client
  },

  chapter2: {
    eyebrow: "Inside the sleeve",
    headline: "Every layer has one job.",
  },

  chapter3: {
    eyebrow: "Retroreflective tape, magnified",
    headline: "Light goes back where it came from.",
  },

  // Layer labels, outside → in. On screen only the names show (tape, shell, membrane, lining);
  // text, spec and sources stay here for the product page and for checking. Figures are typical for this kind of jacket and are
  // written as standards or common construction, not as claims about one product.
  // Every figure has a source; swap in the client's product sheet when it arrives.
  layers: [
    {
      id: "tape",
      name: "Retroreflective tape",
      text: "Glass-bead tape, sewn on. Typically 50 mm wide.",
      spec: "EN ISO 20471 Class 3: at least 0.20 m² reflective + 0.80 m² fluorescent",
      sources: [
        "https://www.centexbel.be/en/problem-solving/testing/high-visibility-clothing-according-en-iso-204712013a12016",
        "https://www.orafol.com/rs/europe/en/vc-104-range", // 50 mm rolls approved to EN ISO 20471
      ],
    },
    {
      id: "shell",
      name: "Fluorescent shell",
      text: "Polyester that glows in daylight. Coated so rain beads off.",
      spec: "Typical: 100% polyester 300D Oxford, PU coated",
      sources: ["https://treestuff.com/portwest-extreme-breathable-rain-jacket"],
    },
    {
      id: "seams",
      name: "Taped seams",
      text: "Tape is heat-sealed over every stitch line, so water can't get in through the needle holes.",
      spec: "",
      sources: ["https://lowes.com/pd/Pioneer-High-Visibility-300D-Waterproof-6-in-1-Bomber-Jacket-with-Detachable-Snap-Hood-Reflective-Tape-Yellow-Green-3XL/5000040757"],
    },
    {
      id: "membrane",
      name: "Breathable membrane",
      text: "A PU film that keeps rain out and lets sweat vapour escape.",
      spec: "Rated under EN 343: protection against rain",
      sources: ["https://treestuff.com/portwest-extreme-breathable-rain-jacket", "https://skanwear.com/blogs/ppe-standards/en-343"],
    },
    {
      id: "lining",
      name: "Mesh lining",
      text: "Light polyester mesh that lets air move and keeps the membrane off your skin.",
      spec: "Typical: 100% polyester mesh",
      sources: ["https://treestuff.com/portwest-extreme-breathable-rain-jacket"],
    },
    {
      id: "wearer",
      name: "You",
      text: "Everything above is here for this.",
      spec: "",
      sources: [],
    },
  ],

  beads: [
    { id: "bead", name: "Glass microbeads", text: "Each one bends the light like a lens." },
    { id: "coat", name: "Mirror coat", text: "Covers the back half of every bead." },
    { id: "binder", name: "Binder", text: "Holds the beads half-sunk in place." },
    { id: "backing", name: "Fabric backing", text: "Sewn onto the jacket." },
    { id: "light", name: "Headlight", text: "The beam returns to its source." },
  ],

  // Screen 3: the client's own Workwear page, word for word
  // (02_Testi/English/what-we-do_abbigliamento.md). Names only on screen.
  screen3: {
    lead: "We design and manufacture products for the protection and safety of workers in every professional environment, as well as products for corporate branding.",
    eyebrow: "Custom solutions that combine technique and style",
    headline: "Each garment is created to meet the specific needs of the client.",
    // "flame-resistant, anti-static, breathable, waterproof, and high-visibility fabrics"
    fabrics: [
      { id: "flame", name: "Flame-resistant" },
      { id: "static", name: "Anti-static" },
      { id: "breathable", name: "Breathable" },
      { id: "waterproof", name: "Waterproof" },
      { id: "hivis", name: "High-visibility" },
    ],
    pillars: ["Bespoke Design", "Ergonomics and Functionality", "Premium Materials", "Certified and Sustainable Fabrics"],
    identity: {
      eyebrow: "A partner for your professional identity",
      headline: "We customize every detail.",
      details: ["Colors", "Finishes", "Logos", "Cuts"],
    },
    volume: {
      eyebrow: "Even with large volumes",
      headline: "The same high-quality standards across every order.",
    },
  },

  /* ---------------------------------------------------------------- the light pages (pages.js)
   * Facts and most sentences come from the client's English texts and Company Profile.
   * Lines marked NEW are written for this design: check them with the client. */
  products: {
    // the giant line running behind the cards
    marquee: ["Workwear", "Protection", "Identity"], // NEW (the three things the range is for)
    title: "What we do",
    // text: what-we-do_*.md
    cards: [
      { tag: "Workwear", name: "Workwear", text: "Clothing lines tailored to each sector, from formal uniforms to technical garments.", img: "products/workwear", pos: "50% 50%" },
      { tag: "PPE", name: "Head protection", text: "Helmets and hard hats resistant to impacts, punctures and electrical hazards.", img: "products/head", pos: "70% 50%" },
      { tag: "PPE", name: "Hearing protection", text: "Earplugs and noise-canceling earmuffs designed for prolonged wear.", img: "products/hearing", pos: "20% 60%" },
      { tag: "PPE", name: "Respiratory protection", text: "Masks and filters for reliable protection, even in critical environments.", img: "products/respiratory", pos: "72% 50%" },
      { tag: "Merchandising", name: "Merchandising", text: "Printing, embroidery and logos on garments and accessories.", img: "products/merchandising", pos: "38% 50%" },
      { tag: "Disposable", name: "Disposable and biodegradable", text: "Tableware, containers and packaging certified to EN 14046 / ISO 14855.", img: "products/disposable", pos: "78% 50%" },
    ],
  },

  thread: {
    title: "One thread, from first sketch to final box.", // NEW
    text: "We manage the entire production cycle in-house, from design to packaging, with direct control over quality, timing, and customization.",
    steps: [
      { name: "Design", text: "Drawn around your brand and the job.", img: "thread/design" },
      { name: "Fabric", text: "Chosen, certified, fully traceable.", img: "thread/fabric" },
      { name: "Cutting", text: "Cut for comfort and movement.", img: "thread/cutting" },
      { name: "Sewing", text: "Made to last and easy to maintain.", img: "thread/sewing" },
      { name: "Embroidery and print", text: "Your logo, colors and finishes.", img: "thread/embroidery" },
      { name: "Packaging and logistics", text: "Packed and shipped worldwide.", img: "thread/logistics" },
    ],
  },

  statement: {
    a: "We learned how to manage risk",
    b: "and from there, we built everything else.",
    by: "Giammarco Boni",
    text: "Sel Safety was born from a daily commitment to responsible choices in designing solutions for workplace safety, with particular attention to people.",
  },

  sectors: {
    title: "Every sector has its own risks. We dress for each one.", // NEW
    items: [
      { name: "Marine", img: "sectors/navale", pos: "50% 40%" },
      { name: "Railways", img: "sectors/ferroviario", pos: "70% 50%" },
      { name: "Aeronautics", img: "sectors/aeronautico", pos: "80% 50%" },
      { name: "Metalworking", img: "sectors/metalmeccanico", pos: "30% 50%" },
      { name: "Energy", img: "sectors/energetico", pos: "78% 50%" },
      { name: "Construction", img: "sectors/edile", pos: "50% 50%" },
      { name: "Food", img: "sectors/alimentare", pos: "45% 50%" },
      { name: "Healthcare", img: "sectors/sanita", pos: "40% 50%" },
      { name: "Hospitality", img: "sectors/alberghiero", pos: "60% 50%" },
      { name: "Catering", img: "sectors/ristorazione", pos: "40% 50%" },
      { name: "Large-scale distribution", img: "sectors/gdo", pos: "70% 50%" },
      { name: "Security", img: "sectors/sorveglianza", pos: "40% 50%" },
    ],
    clientsTitle: "Already working alongside",
    // logos are cropped from the Company Profile: ask for official files and permission to show them
    clients: [
      ["Leonardo", "leonardo"], ["Fincantieri", "fincantieri"], ["Saipem", "saipem"], ["Thales Alenia Space", "thales-alenia-space"],
      ["Snam", "snam"], ["WASS", "wass"], ["Sicuritalia", "sicuritalia"], ["EAV", "eav"], ["ILVA", "ilva"],
      ["Coop", "coop"], ["Selex", "selex"], ["Auricchio", "auricchio"], ["Grana Padano", "grana-padano"], ["Bufala Mediterranea", "bufala-mediterranea"],
    ],
  },

  reach: {
    title: "Born in Italy, delivered worldwide.",
    text: "Consistent top-quality standards, regardless of the client's location.",
    stats: [["3", "production sites"], ["15", "operational offices"]],
    home: { name: "Perugia", lat: 43.11, lon: 12.39 },
    // the offices named on the current site; pins mark the country, not a street address
    offices: [
      { name: "USA", lat: 39, lon: -98 },
      { name: "Mexico", lat: 23.5, lon: -102 },
      { name: "Norway", lat: 61, lon: 9 },
      { name: "Saudi Arabia", lat: 24, lon: 45 },
      { name: "Qatar", lat: 25.3, lon: 51.2 },
      { name: "United Arab Emirates", lat: 24, lon: 54 },
      { name: "Singapore", lat: 1.35, lon: 103.8 },
    ],
  },

  certifications: {
    a: "Six certificates.", // NEW
    b: "One standard of work.", // NEW
    text: "We ensure the safety and reliability of our products by adhering to globally recognized international standards.",
    // order = faces of the cube: front, right, left, top, bottom, back.
    // All six have a certificate file. Oeko-Tex is left out until its certificate arrives.
    // The site calls the last one "Art. 28 TULPS license"; the file is the R.N.I. registration: confirm wording.
    faces: [
      { id: "front", name: "ISO 9001", text: "Quality management" },
      { id: "right", name: "AS9120", text: "Aerospace supply" },
      { id: "left", name: "SA 8000", text: "Fair working conditions" },
      { id: "top", name: "ISO 45001", text: "Health and safety" },
      { id: "bottom", name: "ISO 14001", text: "Environmental management" },
      { id: "back", name: "R.N.I. 01050", text: "Defence register" },
    ],
  },

  showroom: {
    title: "See it for yourself in Perugia.",
    text: "A dedicated space where you can see and experience a selection of workwear and PPE, with personalized advice to guide every choice.",
    address: "Via Sandro Penna 72/G, 06132 Perugia",
    photos: [
      { img: "showroom/8", alt: "Wall of safety shoes in the Perugia showroom" },
      { img: "showroom/4", alt: "The cube desk with blue, red and yellow light lines" },
      { img: "showroom/11", alt: "Rail of yellow high-visibility jackets" },
      { img: "showroom/14", alt: "Showroom lounge with mannequins in workwear" },
      { img: "showroom/7", alt: "Long rail of high-visibility and dark workwear" },
      { img: "showroom/16", alt: "Lounge chairs beside the cube desk" },
      { img: "showroom/10", alt: "Hard hats and brochures on display" },
      { img: "showroom/9", alt: "Mannequins in protective clothing" },
      { img: "showroom/20", alt: "The showroom in blue evening light" },
    ],
  },

  contact: {
    a: "Tell us the risk.", // NEW (answers the founder's quote)
    b: "We'll build the rest.", // NEW
    text: "Tailored solutions in quality, functionality and technology for your team.",
    cta: "Write to us",
    email: "info@selsafety.it",
    phone: "+39 075 579 43 55",
  },

  footer: {
    tagline: "Your global partner",
    columns: [
      { title: "Explore", items: "nav" },
      { title: "Headquarters", lines: ["Via Sandro Penna 72/G", "06132 Perugia, Italy"] },
      { title: "Representative office", lines: ["Via Guglielmo Oberdan 15", "06121 Perugia, Italy"] },
      { title: "Contact", items: "contact" },
    ],
    legal: "© 2026 Sel Safety. All rights reserved. VAT 03642160547",
  },

  meta: ["Perugia, Italy", "3 production sites", "15 operational offices"],
  hud: { label: "SEL / 01", coords: "43.11° N  12.39° E" },

  lookSwitcherLabel: "Look",
};
