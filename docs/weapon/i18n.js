/* 表示言語の切り替え。翻訳表は i18n/en.json (exact / patterns / words / loose)。日本語が元データで、英語表示時だけ表示上で置き換える。 */
(() => {
  const DICT = document.currentScript?.dataset.dict || "i18n/en.json";
  const KEY = "mech_frame_lang", ATTRS = ["title", "aria-label", "placeholder"];
  const JP = /[぀-ヿ一-鿿＀-￯]/;
  const q = new URLSearchParams(location.search).get("lang");
  let lang = q === "en" || q === "ja" ? q : (localStorage.getItem(KEY) || "ja");
  if (lang !== "en") lang = "ja";
  let ready = null, exact = new Map(), patterns = [], words = [], loose = [], long = [];
  const cache = new Map(), missing = new Set();
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regexOf = (key, group, anchor) => {
    const parts = key.split(/\{\d\}/), idx = [...key.matchAll(/\{(\d)\}/g)].map((m) => +m[1]);
    const src = parts.map(esc).join(group);
    return { re: new RegExp(anchor ? "^" + src + "$" : src, anchor ? "s" : "gs"), idx, len: key.length };
  };
  const byLen = (a, b) => b[0].length - a[0].length;
  function build(d) {
    exact = new Map(Object.entries(d.exact ?? {}));
    patterns = Object.entries(d.patterns ?? {}).sort(byLen).map(([k, v]) => ({ ...regexOf(k, "(.+?)", true), out: v }));
    loose = Object.entries(d.loose ?? {}).sort(byLen).map(([k, v]) => ({ ...regexOf(k, "(\\d+(?:\\.\\d+)?)", false), out: v }));
    words = Object.entries(d.words ?? {}).sort(byLen);
    long = [...exact].filter(([k]) => k.length >= 5).sort(byLen);
    cache.clear();
  }
  const fill = (out, m, idx) => out.replace(/\{(\d)\}/g, (_, i) => { const g = m[1 + idx.indexOf(+i)]; return g === undefined ? "" : tr(g); });
  function tr(s) {
    if (lang !== "en" || !exact.size || !JP.test(s)) return s;
    const hit = cache.get(s);
    if (hit !== undefined) return hit;
    const core = s.trim(), lead = s.slice(0, s.length - s.trimStart().length), tail = s.slice(s.trimEnd().length);
    let r = exact.get(s);
    if (r === undefined) {
      const e = exact.get(core);
      if (e !== undefined) r = lead + e + tail;
    }
    if (r === undefined) for (const p of patterns) {
      const m = p.re.exec(core);
      if (m) { r = lead + fill(p.out, m, p.idx) + tail; break; }
    }
    if (r === undefined) {
      r = s;
      for (const p of loose) r = r.replace(p.re, (...m) => fill(p.out, m, p.idx));
      for (const [k, v] of long) if (r.includes(k)) r = r.split(k).join(v);
      for (const [k, v] of words) if (r.includes(k)) r = r.split(k).join(v);
      if (JP.test(r)) missing.add(s);
    }
    cache.set(s, r);
    return r;
  }
  const texts = new WeakMap(), attrs = new WeakMap();
  function doText(n) {
    const v = n.data, rec = texts.get(n);
    if (rec && v === rec.out) { if (lang !== "en") { n.data = rec.orig; texts.delete(n); } return; }
    if (lang !== "en" || !exact.size || !JP.test(v)) return;
    const out = tr(v);
    if (out !== v) { texts.set(n, { orig: v, out }); n.data = out; }
  }
  function doAttr(el, a) {
    const v = el.getAttribute(a);
    if (v === null) return;
    const rec = (attrs.get(el) ?? {})[a];
    if (rec && v === rec.out) { if (lang !== "en") { el.setAttribute(a, rec.orig); delete attrs.get(el)[a]; } return; }
    if (lang !== "en" || !exact.size || !JP.test(v)) return;
    const out = tr(v);
    if (out === v) return;
    if (!attrs.has(el)) attrs.set(el, {});
    attrs.get(el)[a] = { orig: v, out };
    el.setAttribute(a, out);
  }
  function visit(n) {
    if (n.nodeType === 3) { if (!/^(SCRIPT|STYLE)$/.test(n.parentNode?.nodeName)) doText(n); }
    else if (n.nodeType === 1 && n.nodeName !== "SCRIPT" && n.nodeName !== "STYLE") for (const a of ATTRS) doAttr(n, a);
  }
  function walk(root) {
    visit(root);
    if (root.nodeType !== 1) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    while (w.nextNode()) visit(w.currentNode);
  }
  const observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "characterData") doText(r.target);
      else if (r.type === "attributes") doAttr(r.target, r.attributeName);
      else for (const n of r.addedNodes) walk(n);
    }
  });
  const nativeAlert = window.alert.bind(window), nativeConfirm = window.confirm.bind(window);
  window.alert = (m) => nativeAlert(tr(String(m)));
  window.confirm = (m) => nativeConfirm(tr(String(m)));
  async function load() {
    ready ??= fetch(DICT, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(build).catch((e) => { console.warn("翻訳表を読み込めません (ローカルサーバー経由で開いてください)", e); ready = null; });
    await ready;
  }
  async function apply() {
    if (lang === "en") await load();
    document.documentElement.lang = lang;
    walk(document.documentElement);
  }
  async function set(next) {
    lang = next === "en" ? "en" : "ja";
    localStorage.setItem(KEY, lang);
    await apply();
    const sel = document.getElementById("lang");
    if (sel) sel.value = lang;
  }
  window.i18n = { set, get lang() { return lang; }, translate: tr, missing: () => [...missing], reload: async () => { ready = null; await apply(); } };
  const sel = document.getElementById("lang");
  if (sel) { sel.value = lang; sel.addEventListener("change", () => set(sel.value)); }
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  if (lang === "en") apply();
})();
