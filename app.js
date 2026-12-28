// RuleBox site demos. Each demo runs the REAL RuleBox engine (engine.wasm, compiled from the
// same Rust code as the checkout rule). Demos play by themselves when visible; the first touch,
// key or edit inside a demo stops its animation and hands control to the visitor.
import { loadEngine } from "./engine.js";

const me = document.currentScript || document.querySelector('script[src$="app.js"]');
const PAGE_LANG = me.dataset.lang || "en";
const CURRENCY = me.dataset.currency || "USD";
const TXT = { ok: me.dataset.ok, blocked: me.dataset.blocked, yours: me.dataset.yourTurn };
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const htmlLang = document.documentElement.lang;
const money = (n) => new Intl.NumberFormat(htmlLang, { style: "currency", currency: CURRENCY }).format(n);
const kg = (n) => new Intl.NumberFormat(htmlLang, { style: "unit", unit: "kilogram", maximumFractionDigits: 1 }).format(n);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
/** Local date in n days, "YYYY-MM-DD". */
const isoDay = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const evaluate = await loadEngine();

function showResult(demo, messages) {
  const box = demo.querySelector(".result");
  box.replaceChildren();
  if (messages.length === 0) {
    box.className = "result ok";
    box.textContent = "✓ " + TXT.ok;
  } else {
    box.className = "result bad";
    const s = document.createElement("small");
    s.textContent = TXT.blocked;
    const m = document.createElement("div");
    m.textContent = messages[0];
    m.dir = "auto";
    box.append(s, m);
  }
}

const line = (title, quantity, productLimits, id = "1") => ({
  quantity, title, productLimits,
  product: `gid://shopify/Product/${id}`, variant: `gid://shopify/ProductVariant/${id}1`,
});
const cart = (lines, extra = {}) => ({ language: PAGE_LANG, country: null, b2b: false, orders: null, subtotal: 0, rate: 1, currency: CURRENCY, lines, ...extra });

// --- Demo definitions: state <-> DOM, engine call, autoplay script ---------------------------

const DEMOS = {
  max: {
    read: (d) => ({ limit: clamp(+d.q("limit").value || 1, 1, 99), qty: +d.q("qty").value }),
    run: (d, s) => evaluate({ config: null, cart: cart([line(d.q("title").textContent, s.qty, { max: s.limit })]) }).messages,
    script: [["qty", 1], ["qty", 2], ["qty", 3], ["wait"], ["qty", 2]],
  },
  step: {
    read: (d) => ({ limit: clamp(+d.q("limit").value || 2, 2, 99), qty: +d.q("qty").value }),
    run: (d, s) => evaluate({ config: null, cart: cart([line(d.q("title").textContent, s.qty, { step: s.limit })]) }).messages,
    script: [["qty", 6], ["qty", 7], ["wait"], ["qty", 12]],
  },
  amount: {
    read: (d) => ({ limit: clamp(+d.q("limit").value || 1, 1, 100000), q0: +d.q("qty0").value, q1: +d.q("qty1").value }),
    run: (d, s) => {
      const prices = [...d.querySelectorAll("[data-price]")].map((e) => +e.dataset.price);
      const subtotal = s.q0 * prices[0] + s.q1 * prices[1];
      d.q("subtotal").value = money(subtotal);
      const lines = [line(d.q("title1").textContent, s.q0, null, "1"), line(d.q("title2").textContent, s.q1, null, "2")].filter((l) => l.quantity > 0);
      const config = { v: 1, enabled: true, rules: [{ id: "cart", scope: { type: "cart" }, limit: { minAmount: s.limit } }] };
      return evaluate({ config, cart: cart(lines, { subtotal }) }).messages;
    },
    script: [["qty0", 1], ["qty1", 0], ["wait"], ["qty0", 2], ["qty1", 1]],
  },
  pro: {
    // Country names in the page language, from the browser (no translation file needed).
    init: (d) => {
      const names = new Intl.DisplayNames([htmlLang], { type: "region" });
      for (const c of ["FR", "DE", "US", "JP", "BR", "IN"]) d.q("country").add(new Option(names.of(c), c));
    },
    read: (d) => ({
      limit: clamp(+d.q("limit").value || 1, 1, 99), cond: d.q("cond").value, country: d.q("country").value,
      b2b: d.q("b2b").checked, ordered: d.q("ordered").checked, qty: +d.q("qty").value,
    }),
    run: (d, s) => {
      const when = { country: { countries: ["FR"] }, b2b: { b2b: true }, new: { newCustomer: true } }[s.cond];
      const config = { v: 1, enabled: true, rules: [{ id: "pro", scope: { type: "each_product" }, limit: { max: s.limit }, when }] };
      return evaluate({ config, cart: cart([line(d.q("title").textContent, s.qty, null)], { country: s.country, b2b: s.b2b, orders: s.ordered ? 3 : 0 }) }).messages;
    },
    script: [["country", "DE"], ["country", "FR"], ["wait"], ["cond", "b2b"], ["b2b", true], ["wait"], ["cond", "new"], ["ordered", true], ["ordered", false], ["b2b", false], ["cond", "country"]],
  },
  group: {
    // One shared limit for three products ("combined" rule with a name), as a collection rule does.
    read: (d) => ({ limit: clamp(+d.q("limit").value || 1, 1, 99), q: [0, 1, 2].map((i) => +d.q(`qty${i}`).value) }),
    run: (d, s) => {
      const lines = s.q.map((q, i) => line(d.q(`title${i}`).textContent, q, null, String(i + 1))).filter((l) => l.quantity > 0);
      const config = { v: 1, enabled: true, rules: [{ id: "drop", scope: { type: "product", ids: ["1", "2", "3"].map((i) => `gid://shopify/Product/${i}`), combined: true, label: d.q("drop").textContent }, limit: { max: s.limit } }] };
      return evaluate({ config, cart: cart(lines) }).messages;
    },
    script: [["qty0", 1], ["qty1", 1], ["qty2", 1], ["qty2", 2], ["wait"], ["qty0", 0]],
  },
  weight: {
    init: (d) => d.querySelectorAll("[data-kg]").forEach((p) => (p.textContent = kg(+p.dataset.kg))),
    read: (d) => ({ limit: clamp(+d.q("limit").value || 1, 1, 1000), q0: +d.q("qty0").value, q1: +d.q("qty1").value }),
    run: (d, s) => {
      const per = [...d.querySelectorAll("[data-kg]")].map((e) => +e.dataset.kg);
      d.q("total").value = kg(s.q0 * per[0] + s.q1 * per[1]);
      const lines = [line(d.q("title0").textContent, s.q0, null, "1"), line(d.q("title1").textContent, s.q1, null, "2")]
        .map((l, i) => ({ ...l, grams: per[i] * 1000 })).filter((l) => l.quantity > 0);
      const config = { v: 1, enabled: true, rules: [{ id: "cart", scope: { type: "cart" }, limit: { maxWeight: s.limit, weightUnit: "kg" } }] };
      return evaluate({ config, cart: cart(lines) }).messages;
    },
    script: [["qty0", 6], ["qty1", 3], ["qty0", 12], ["qty0", 14], ["wait"], ["qty0", 13]],
  },
  trigger: {
    // "With the console, at most N games": the rule only exists when product 1 is in the cart.
    read: (d) => ({ limit: clamp(+d.q("limit").value || 1, 1, 99), q0: +d.q("qty0").value, q1: +d.q("qty1").value }),
    run: (d, s) => {
      const lines = [line(d.q("title0").textContent, s.q0, null, "1"), line(d.q("title1").textContent, s.q1, null, "2")].filter((l) => l.quantity > 0);
      const config = { v: 1, enabled: true, rules: [{ id: "games", scope: { type: "product", ids: ["gid://shopify/Product/2"] }, when: { cartHas: ["gid://shopify/Product/1"] }, limit: { max: s.limit } }] };
      return evaluate({ config, cart: cart(lines) }).messages;
    },
    script: [["qty1", 3], ["wait"], ["qty0", 1], ["wait"], ["qty1", 2]],
  },
  incompatible: {
    // "Blocked" product rule with a trigger: the pre-order item cannot be paid with the in-stock one.
    read: (d) => ({ q0: +d.q("qty0").value, q1: +d.q("qty1").value }),
    run: (d, s) => {
      const lines = [line(d.q("title0").textContent, s.q0, null, "1"), line(d.q("title1").textContent, s.q1, null, "2")].filter((l) => l.quantity > 0);
      const config = { v: 1, enabled: true, rules: [{ id: "pre", scope: { type: "product", ids: ["gid://shopify/Product/1"] }, when: { cartHas: ["gid://shopify/Product/2"] }, limit: { blocked: true } }] };
      return evaluate({ config, cart: cart(lines) }).messages;
    },
    script: [["qty1", 1], ["wait"], ["qty0", 0], ["wait"], ["qty0", 1], ["qty1", 0]],
  },
  dates: {
    // Arrival dates (second checkout function): the same date only. An emptied field = in stock today.
    init: (d) => ["date0", "date1"].forEach((k) => (d.q(k).value = isoDay(k === "date0" ? 0 : 60))),
    read: (d) => ({ dates: [0, 1].map((i) => d.q(`date${i}`).value) }),
    run: (d, s) => {
      const lines = s.dates.map((date, i) => ({ ...line(d.q(`title${i}`).textContent, 1, null, String(i + 1)), date: date || null }));
      const dateGap = { v: 1, enabled: true, maxGapDays: 0, owner: "product", namespace: "custom", key: "arrival", undated: "stock" };
      return evaluate({ config: null, dateGap, cart: cart(lines, { today: isoDay(0) }) }).messages;
    },
    script: [["wait"], ["date1", isoDay(0)], ["wait"], ["date1", isoDay(60)]],
  },
  tag: {
    // Tag rule, each product on its own: Shopify tells the checkout "has one of the rule tags".
    read: (d) => ({ q: [0, 1, 2].map((i) => +d.q(`qty${i}`).value) }),
    run: (d, s) => {
      const tagged = [...d.querySelectorAll(".row.item")].map((row) => !!row.querySelector("[data-tagged]"));
      const lines = s.q.map((q, i) => ({ ...line(d.q(`title${i}`).textContent, q, null, String(i + 1)), hasTag: tagged[i] })).filter((l) => l.quantity > 0);
      const config = { v: 1, enabled: true, rules: [{ id: "tag", scope: { type: "tag", values: [d.querySelector("[data-tagged]").textContent] }, limit: { max: 1 } }] };
      return evaluate({ config, cart: cart(lines) }).messages;
    },
    script: [["qty2", 6], ["wait"], ["qty0", 2], ["wait"], ["qty0", 1]],
  },
  lang: {
    read: (d) => ({ lang: d.q("lang").value, title: d.q("title").value }),
    run: (d, s) => evaluate({ config: null, cart: cart([line(s.title, 5, { max: 3 })], { language: s.lang }) }).messages,
    script: ["fr", "ja", "ar", "de", "pt_br", "hi", "zh_cn", "es"].filter((l) => l !== PAGE_LANG).slice(0, 6).map((l) => ["lang", l]),
  },
};

function setup(el) {
  const def = DEMOS[el.dataset.demo];
  el.q = (k) => el.querySelector(`[data-k="${k}"]`);
  el.querySelectorAll("[data-price]").forEach((p) => (p.textContent = money(+p.dataset.price)));
  def.init?.(el);
  const update = () => showResult(el, def.run(el, def.read(el)));
  let playing = false;
  let token = 0;

  // Steppers (+/−) for quantities.
  el.querySelectorAll("[data-step]").forEach((b) =>
    b.addEventListener("click", () => {
      const out = el.q(b.dataset.line !== undefined ? `qty${b.dataset.line}` : "qty");
      out.value = String(clamp(+out.value + +b.dataset.step, 0, 99));
      update();
    }),
  );
  el.addEventListener("input", update);
  el.addEventListener("change", update);

  // Any interaction = the visitor takes control.
  const takeOver = () => {
    if (!playing) return;
    playing = false;
    token++;
    el.querySelector(".replay").hidden = false;
    if (!el.querySelector(".yours")) {
      const y = document.createElement("p");
      y.className = "yours";
      y.textContent = TXT.yours;
      el.querySelector(".result").before(y);
    }
  };
  ["pointerdown", "keydown", "focusin"].forEach((ev) => el.addEventListener(ev, takeOver, { capture: true }));

  async function play() {
    const my = ++token;
    playing = true;
    el.querySelector(".replay").hidden = true;
    for (let round = 0; round < 3 && playing && my === token; round++) {
      for (const [k, v] of def.script) {
        await sleep(k === "wait" ? 1400 : 1300);
        if (!playing || my !== token) return;
        if (k !== "wait") {
          const f = el.q(k);
          if (f.type === "checkbox") f.checked = v; else f.value = String(v);
          update();
        }
      }
      await sleep(1800);
    }
    if (my === token) { playing = false; el.querySelector(".replay").hidden = false; }
  }
  el.querySelector(".replay").addEventListener("click", (e) => {
    e.stopPropagation();
    play();
  });

  update();
  if (!reduced) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((x) => x.isIntersecting)) {
        io.disconnect();
        play();
      }
    }, { threshold: 0.5 });
    io.observe(el);
  }
}

// One demo per task, yielding in between: setting all of them up at once was a single long task
// that froze slow phones right after the first paint (Lighthouse "total blocking time").
const yieldToBrowser = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((r) => setTimeout(r)));
for (const el of document.querySelectorAll("[data-demo]")) {
  await yieldToBrowser();
  setup(el);
}

// Hero illustration: the real message the engine gives for 3 items with a maximum of 2.
const heroMsg = document.querySelector("[data-hero-msg]");
if (heroMsg) {
  const title = document.querySelector(".hc-title").textContent;
  heroMsg.textContent = evaluate({ config: null, cart: cart([line(title, 3, { max: 2 })]) }).messages[0] || "";
  heroMsg.dir = "auto";
}
