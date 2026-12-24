// Length is measured in stitch widths before converting to 8 m skeins.
export const defaults = { fabric: 14, strands: 2, allowance: 20, margin: 3 };
export const codeKey = (s) => s.trim().replace(/\s+/g, " ").toUpperCase();
export const unknown = (s) => /^THREAD \d+$/.test(codeKey(s));
export function requirements(p, settings = p.floss || defaults) {
  const widths = p.threads.map(() => 0);
  for (const id of Object.values(p.cells)) widths[id - 1] += 2 * Math.SQRT2 + 2;
  for (const r of p.special || []) {
    const length = Math.hypot(r.u - r.x, r.v - r.y);
    widths[r.thread - 1] +=
      r.kind === "knot" ? 5 : r.kind === "back" ? 2 * length : length + 1;
  }
  return widths.map(
    (width) =>
      (((((width * 0.0254) / settings.fabric) * settings.strands) / 6) *
        (1 + settings.allowance / 100)) /
      8,
  );
}
export function plan(projects, stock) {
  const totals = new Map();
  let unknownCount = 0;
  for (const p of projects) {
    if (p.overlay) continue;
    requirements(p).forEach((amount, i) => {
      if (!amount) return;
      const t = p.threads[i],
        key = codeKey(t.name);
      if (!key || unknown(key)) {
        unknownCount++;
        return;
      }
      totals.set(
        key,
        (totals.get(key) || 0) + Math.max(0, amount - (t.owned || 0)),
      );
    });
  }
  return {
    unknownCount,
    items: [...totals].map(([key, need]) => ({
      key,
      need,
      buy: Math.max(0, Math.ceil(need - (stock.get(key) || 0))),
    })),
  };
}
const store = "grove.shared.v1";
export function validateStock(entries) {
  if (
    !Array.isArray(entries) ||
    !entries.every(
      (pair) =>
        Array.isArray(pair) &&
        pair.length === 2 &&
        typeof pair[0] === "string" &&
        pair[0].length <= 100 &&
        pair[0] === codeKey(pair[0]) &&
        Number.isFinite(pair[1]) &&
        pair[1] >= 0 &&
        pair[1] <= 100000,
    )
  )
    throw Error("Invalid shared stock");
}
export function stock() {
  const data = JSON.parse(localStorage.getItem(store) || "[]");
  validateStock(data);
  return new Map(data);
}
export function restoreStock(entries) {
  const current = stock();
  for (const [k, v] of entries) if (!current.has(k)) current.set(k, v);
  localStorage.setItem(store, JSON.stringify([...current]));
}
export function inventory(projects) {
  const el = (id) => document.getElementById(id);
  const dialog = document.createElement("dialog");
  dialog.id = "inventory";
  dialog.innerHTML = `<div class=row><h2>Shared stash</h2><button id=stockClose>Close</button></div>
 <p>Enter only spare skeins. Leave out floss already assigned to a project. Names match across projects by brand and code, ignoring case and repeated spaces.</p>
 <h3>Include projects</h3><p>Skip restored duplicates. Manual marker charts are excluded.</p><div id=projectList></div>
 <h3>Spare skeins</h3><p>Each quantity is deducted once from the combined shortfall. Estimates use the settings in each journal.</p>
 <div class=row><label>Brand and code<input id=stockCode maxlength=80 placeholder="DMC 310"></label><button id=stockAdd>Add code</button></div>
 <div id=spares></div><h3>Estimated shopping list</h3><p id=stockWarning></p><div id=shopping></div><button id=stockSave>Save list</button>`;
  el("view").append(dialog);
  const supply = stock(),
    chosen = new Set();
  function save() {
    try {
      localStorage.setItem(store, JSON.stringify([...supply]));
    } catch {
      alert("Could not save the shared stash. Check device storage.");
    }
  }
  function refresh() {
    const { items, unknownCount } = plan([...chosen], supply);
    el("stockWarning").textContent = unknownCount
      ? unknownCount +
        " unmapped thread groups excluded. Enter their codes in Edit thread."
      : "";
    el("shopping").innerText =
      items
        .filter((t) => t.buy)
        .map((t) => t.key + " × " + t.buy + " skein" + (t.buy === 1 ? "" : "s"))
        .join("\n") || "No extra skeins estimated for the mapped threads.";
  }
  function rows() {
    el("spares").replaceChildren();
    const keys = new Set([
      ...supply.keys(),
      ...plan([...chosen], supply).items.map((t) => t.key),
    ]);
    for (const key of [...keys].sort()) {
      const row = document.createElement("label");
      row.className = "stock";
      const n = document.createElement("input");
      n.type = "number";
      n.step = "any";
      n.min = 0;
      n.max = 100000;
      n.value = supply.get(key) || 0;
      n.oninput = () => {
        if (n.value && n.validity.valid) {
          supply.set(key, n.valueAsNumber);
          save();
          refresh();
        }
      };
      n.onchange = () => (n.value = supply.get(key) || 0);
      row.append(key, n);
      el("spares").append(row);
    }
    refresh();
  }
  for (const p of projects)
    if (!p.overlay) {
      const line = document.createElement("label"),
        box = document.createElement("input");
      line.className = "projectChoice";
      box.type = "checkbox";
      box.checked = true;
      chosen.add(p);
      box.onchange = () => {
        if (box.checked) chosen.add(p);
        else chosen.delete(p);
        rows();
      };
      line.append(box, p.name);
      el("projectList").append(line);
    }
  el("stockAdd").onclick = () => {
    const k = codeKey(el("stockCode").value);
    if (!k || unknown(k) || k.length > 100)
      return alert("Enter a brand and floss code.");
    if (!supply.has(k)) supply.set(k, 0);
    save();
    rows();
    el("stockCode").value = "";
  };
  el("stockSave").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [el("shopping").innerText + "\n" + el("stockWarning").textContent],
        { type: "text/plain" },
      ),
    );
    a.download = "shared-shopping.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  el("stockClose").onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  rows();
  dialog.showModal();
}

export function saveSpareChanges(changes) {
  const current = stock();
  for (const [key,n] of changes) current.set(key,n);
  validateStock([...current]);
  localStorage.setItem(store, JSON.stringify([...current]));
  return current;
}
