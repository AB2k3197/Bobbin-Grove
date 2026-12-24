// Chart navigation never changes progress. Coordinates in saved data are zero-based.
const el = (id) => document.getElementById(id);
const coords = (k) => k.split(",").map(Number);
export function reviewGroups(p) {
  const groups = new Map();
  for (const [key, id] of Object.entries(p.cells)) {
    groups.set(id, groups.has(id) ? null : key);
  }
  for (const k of groups.values())
    if (k && !p.review[k]) p.review[k] = { reason: "Only occurrence" };
}
export function validExtras(p) {
  const valid = (k) =>
    /^\d+,\d+$/.test(k) &&
    coords(k).every((v, i) => v >= 0 && v < (i ? p.rows : p.cols));
  const image = (s) =>
    typeof s === "string" &&
    /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(s);
  for (const v of [p.park, p.review, p.dates, p.floss])
    if (v !== undefined && (!v || typeof v !== "object" || Array.isArray(v)))
      return false;
  if (
    p.dates &&
    !Object.entries(p.dates).every(
      ([k, v]) => valid(k) && /^\d{4}-\d{2}-\d{2}$/.test(v),
    )
  )
    return false;
  if (p.floss) {
    const { fabric, strands, allowance, margin } = p.floss;
    if (
      margin !== undefined &&
      (!Number.isFinite(margin) || margin < 0 || margin > 100)
    )
      return false;
    if (
      !Number.isFinite(fabric) ||
      fabric < 1 ||
      fabric > 100 ||
      !Number.isInteger(strands) ||
      strands < 1 ||
      strands > 6 ||
      !Number.isFinite(allowance) ||
      allowance < 0 ||
      allowance > 300
    )
      return false;
  }
  if (
    !p.threads.every(
      (t) =>
        t.owned === undefined ||
        (Number.isFinite(t.owned) && t.owned >= 0 && t.owned <= 100000),
    )
  )
    return false;
  if (
    p.overlay &&
    (!Array.isArray(p.overlay) ||
      !p.overlay.length ||
      !p.threads.length ||
      !p.overlay.every(
        (t) =>
          image(t.src) &&
          [t.x, t.y, t.cols, t.rows].every(
            (n) => Number.isInteger(n) && n >= 0 && n <= 10000,
          ),
      ))
  )
    return false;
  if (
    p.review &&
    !Object.entries(p.review).every(
      ([k, r]) =>
        valid(k) &&
        typeof r.reason === "string" &&
        (!r.thumb || image(r.thumb)),
    )
  )
    return false;
  if (p.park && !Object.values(p.park).every(valid)) return false;
  return (
    !p.area ||
    [p.area.x, p.area.y, p.area.w, p.area.h].every(
      (n) => Number.isInteger(n) && n >= 0 && n <= 10000,
    )
  );
}
export function workstation(
  p,
  { save, paint, center, active, matches, select, changeCell, setMode },
) {
  let target = null,
    cursor = -1;
  p.park ??= {};
  p.review ??= {};
  const layers = (p.overlay || []).map((item) => {
    let img = new Image();
    img.onload = paint;
    img.src = item.src;
    return { ...item, img };
  });
  const bar = el("controls");
  bar.innerHTML =
    "<button id=next class=primary>Next stitch</button><button id=inspect>Review</button><button id=work>Chart tools</button><button id=journal>Journal</button>";
  const dialogs = document.createElement("div");
  dialogs.innerHTML = `<dialog id=workbox><h2>Chart tools</h2>
 <button id=contrast>High contrast</button>
 <p id=parking></p><div class=row><button id=park>Park here</button><button id=resume>Return to pin</button><button id=unpark>Clear pin</button></div>
 <h3>Working area</h3><p>Focus on a rectangle. Next stitch and marking stay inside it.</p>
 <div class=grid2><label>First column<input id=ax type=number min=1></label><label>First row<input id=ay type=number min=1></label><label>Width<input id=aw type=number min=1></label><label>Height<input id=ah type=number min=1></label></div>
 <p class=row><button id=focusArea class=primary>Use area</button><button id=clearArea>Whole chart</button><button id=closeWork>Close</button></p></dialog>
 <dialog id=reviewBox><h2>Check a symbol</h2><p id=reason></p><div class=row><img id=observed width=60 alt="Printed symbol"><span id=match></span></div>
 <p>Compare with your chart. Choose the correct thread or leave the square blank.</p><div class=row id=choices></div><p class=row><button id=keep class=primary>Looks right</button><button id=skipCheck>Skip</button><button id=endCheck>Close</button></p></dialog>`;
  bar.after(dialogs);
  const say = (text) => (el("hint").textContent = text);
  function position(k) {
    let [x, y] = coords(k);
    return "Row " + (y + 1) + " · Column " + (x + 1);
  }
  function within(x, y) {
    let a = p.area;
    return !a || (x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h);
  }
  function go(k) {
    target = k;
    let [x, y] = coords(k);
    cursor = y * p.cols + x;
    center(x, y);
    say(position(k) + " · " + (p.threads[p.cells[k] - 1]?.name || "Blank"));
  }
  el("next").hidden = !!p.overlay;
  el("next").onclick = () => {
    let first = Infinity,
      next = Infinity;
    for (const k in p.cells) {
      if (p.done[k] || (active() && !matches(active(),p.cells[k]))) continue;
      let [x, y] = coords(k);
      if (!within(x, y)) continue;
      const i = y * p.cols + x;
      if (i > cursor) next = Math.min(next, i);
      first = Math.min(first, i);
    }
    const i = Number.isFinite(next) ? next : first;
    if (!Number.isFinite(i)) {
      say("No unfinished full crosses here. Try All, Whole chart or Special.");
      return;
    }
    setMode("Mark");
    go((i % p.cols) + "," + Math.floor(i / p.cols));
  };
  function refresh() {
    let n = Object.keys(p.review).length;
    el("inspect").hidden = !n;
    el("inspect").textContent = "Review (" + n + ")";
    el("work").textContent = p.area ? "Area active" : "Chart tools";
    document
      .getElementById("view")
      .classList.toggle("contrast", p.contrast === true);
  }
  function tools() {
    const id = active() || p.cells[target],
      pin = p.park[id];
    el("parking").textContent = id
      ? p.threads[id - 1].name +
        " · " +
        (pin
          ? position(pin)
          : "No pin yet. Choose Next stitch or tap a cell first.")
      : "Select a thread and use Next stitch to pin your place.";
    el("park").disabled = !id || !target;
    el("resume").disabled = el("unpark").disabled = !pin;
    el("contrast").setAttribute("aria-pressed", String(!!p.contrast));
    el("contrast").textContent = p.contrast
      ? "High contrast on"
      : "High contrast off";
    el("park").onclick = () => {
      p.park[id] = target;
      save();
      tools();
    };
    el("unpark").onclick = () => {
      delete p.park[id];
      save();
      tools();
    };
    el("resume").onclick = () => {
      el("workbox").close();
      select(id);
      go(pin);
    };
  }
  el("work").onclick = () => {
    el("ax").value = (p.area?.x || 0) + 1;
    el("ay").value = (p.area?.y || 0) + 1;
    el("aw").value = p.area?.w || p.cols;
    el("ah").value = p.area?.h || p.rows;
    tools();
    el("workbox").showModal();
  };
  el("contrast").onclick = () => {
    p.contrast = !p.contrast;
    tools();
    refresh();
    paint();
    save();
  };
  el("closeWork").onclick = () => el("workbox").close();
  el("focusArea").onclick = () => {
    let [x, y, w, h] = ["ax", "ay", "aw", "ah"].map(
      (id) => el(id).valueAsNumber,
    );
    if (
      ![x, y, w, h].every((n) => Number.isInteger(n) && n > 0) ||
      x + w - 1 > p.cols ||
      y + h - 1 > p.rows
    )
      return alert(
        "Keep the area inside this chart of " +
          p.cols +
          " columns and " +
          p.rows +
          " rows.",
      );
    p.area = { x: x - 1, y: y - 1, w, h };
    cursor = -1;
    target = null;
    el("workbox").close();
    refresh();
    save();
    center(x - 1, y - 1);
    say("Working area on. Choose Area active to change it.");
  };
  el("clearArea").onclick = () => {
    delete p.area;
    cursor = -1;
    el("workbox").close();
    refresh();
    save();
    el("fit").click();
    say("Whole chart active.");
  };
  let index = 0;
  function review() {
    const keys = Object.keys(p.review),
      box = el("reviewBox");
    if (!keys.length) {
      box.close();
      say("Review complete. Check the chart against your original.");
      return;
    }
    index %= keys.length;
    const k = keys[index],
      flag = p.review[k],
      id = p.cells[k],
      t = p.threads[id - 1];
    go(k);
    el("reason").textContent =
      position(k) + " · " + flag.reason + " · " + keys.length + " left";
    const src = flag.thumb || t?.thumb;
    el("observed").hidden = !src;
    if (src) el("observed").src = src;
    el("match").textContent = "Assigned to " + (t?.name || "Blank");
    function finish(value) {
      delete p.review[k];
      if (value !== id) changeCell(k, value, flag);
      else save();
      refresh();
      review();
    }
    el("choices").replaceChildren();
    for (const item of [...p.threads, { id: 0, name: "Blank" }]) {
      if (item.id === id) continue;
      const b = document.createElement("button");
      if (item.thumb) {
        let img = new Image(28, 28);
        img.src = item.thumb;
        img.alt = "";
        b.append(img);
      }
      b.append(item.name);
      b.onclick = () => finish(item.id);
      el("choices").append(b);
    }
    el("keep").onclick = () => finish(id);
    el("skipCheck").onclick = () => {
      index++;
      review();
    };
    el("endCheck").onclick = () => box.close();
    if (!box.open) box.showModal();
  }
  el("inspect").onclick = review;
  function backdrop(ctx, x, y, s) {
    for (const l of layers)
      if (l.img.naturalWidth)
        ctx.drawImage(l.img, x + l.x * s, y + l.y * s, l.cols * s, l.rows * s);
  }
  function outline(ctx, x, y, s) {
    if (p.area) {
      let a = p.area;
      ctx.save();
      ctx.fillStyle = "#0c262857";
      ctx.beginPath();
      ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.rect(x + a.x * s, y + a.y * s, a.w * s, a.h * s);
      ctx.fill("evenodd");
      ctx.restore();
    }
    if (!target) return;
    let [i, j] = coords(target);
    ctx.save();
    for (let [color, width] of [
      ["white", 6],
      ["#bf3104", 3],
    ]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(x + i * s, y + j * s, s, s);
    }
    ctx.restore();
  }
  refresh();
  return {
    within,
    refresh,
    backdrop,
    outline,
    reset() {
      target = null;
      cursor = -1;
    },
    mark(k) {
      target = k;
      let [x, y] = coords(k);
      cursor = y * p.cols + x;
    },
  };
}
