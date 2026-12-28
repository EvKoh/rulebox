// Loads the in-browser RuleBox engine (same Rust code as the checkout rule) and exposes
// evaluate(input) -> {messages:[...]}. Works in browsers and in Node (tests).
export async function loadEngine(source) {
  const bytes = source ?? (await (await fetch(new URL("./engine.wasm", import.meta.url))).arrayBuffer());
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const ex = instance.exports;
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const call = (fn, input) => {
    const data = enc.encode(JSON.stringify(input));
    const ptr = ex.alloc(data.length);
    new Uint8Array(ex.memory.buffer, ptr, data.length).set(data);
    const packed = fn(ptr, data.length);
    ex.free(ptr, data.length);
    const outPtr = Number(packed >> 32n);
    const outLen = Number(packed & 0xffffffffn);
    const text = dec.decode(new Uint8Array(ex.memory.buffer, outPtr, outLen).slice());
    ex.free(outPtr, outLen);
    return JSON.parse(text);
  };
  const evaluate = (input) => call(ex.evaluate, input);
  // Rules that contradict each other (extensions/order-limits/src/lint.rs):
  // config -> {conflicts:[{a, b, kind, certain}]} (a, b = rule positions).
  evaluate.conflicts = (config) => call(ex.conflicts, config);
  return evaluate;
}
