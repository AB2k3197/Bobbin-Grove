// Points are measured in chart squares from the top-left grid intersection.
const $ = (id) => document.getElementById(id);
const types = {
  half: "Half cross",
  quarter: "Quarter cross",
  back: "Backstitch",
  knot: "Knot",
};
export function validSpecial(p) {
  if (
    !p.threads.every(
      (t) =>
        t.symbol === undefined ||
        (typeof t.symbol === "string" && t.symbol.length <= 8),
    )
  )
    return false;
  if (p.special === undefined) return true;
  if (!Array.isArray(p.special) || (p.overlay && p.special.length))
    return false;
  return p.special.every((r) => {
    if (
      !r ||
      !Object.hasOwn(types, r.kind) ||
      !Number.isInteger(r.thread) ||
      !p.threads[r.thread - 1] ||
      typeof r.done !== "boolean"
    )
      return false;
    if (r.date !== undefined && !/^\d{4}-\d\d-\d\d$/.test(r.date)) return false;
    const { x, y, u, v } = r;
    if (
      ![x, y, u, v].every(
        (n, i) =>
          Number.isFinite(n) &&
          n >= 0 &&
          n <= (i % 2 ? p.rows : p.cols) &&
          Number.isInteger(n * 2),
      )
    )
      return false;
    switch (r.kind) {
      case "knot":
        return x === u && y === v && x % 1 === 0.5 && y % 1 === 0.5;
      case "half":
        return (
          Math.abs(x - u) === 1 &&
          Math.abs(y - v) === 1 &&
          [x, y, u, v].every(Number.isInteger)
        );
      case "quarter":
        return (
          Math.abs(x - u) === 0.5 &&
          Math.abs(y - v) === 0.5 &&
          x % 1 === 0.5 &&
          y % 1 === 0.5
        );
      case "back":
        return (x !== u || y !== v) && [x, y, u, v].every(Number.isInteger);
    }
  });
}
export function tally(p) {
  const all = p.special || [],
    full = Object.keys(p.cells).length,
    finished = Object.keys(p.done).length;
  let done = finished;
  const groups = { full: [finished, full] };
  for (const r of all) {
    const pair = (groups[r.kind] ??= [0, 0]);
    pair[1]++;
    if (r.done) {
      pair[0]++;
      done++;
    }
  }
  return {
    done,
    total: full + all.length,
    description: Object.entries(groups)
      .map(([k, pair]) => (types[k] || "Full cross") + " " + pair.join("/"))
      .join(" · "),
  };
}
export function drawSpecial(p, c, tx, ty, s, active = 0, preview = false) {
  c.save();
  c.lineCap = "round";
  for (const r of p.special || []) {
    if (preview && !r.done) continue;
    c.globalAlpha = active && r.thread !== active ? 0.17 : 1;
    let a = tx + r.x * s,
      b = ty + r.y * s,
      d = tx + r.u * s,
      e = ty + r.v * s;
    const color = p.threads[r.thread - 1].color;
    const width = Math.max(
      1,
      Math.min(9, s * (r.kind === "back" ? 0.065 : 0.125)),
    );
    for (const [ink, w] of [
      ["#fff", width + 3],
      [preview ? color : r.done ? "#00815c" : color, width],
    ]) {
      c.strokeStyle = ink;
      c.lineWidth = w;
      c.beginPath();
      if (r.kind === "knot") c.arc(a, b, Math.max(1, s * 0.14), 0, Math.PI * 2);
      else {
        c.moveTo(a, b);
        c.lineTo(d, e);
      }
      c.stroke();
    }
    if (!preview && r.done && s >= 14) {
      c.fillStyle = "#006749";
      c.beginPath();
      c.arc((a + d) / 2, (b + e) / 2, 9, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "white";
      c.font = "bold 13px system-ui";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("✓", (a + d) / 2, (b + e) / 2);
    }
  }
  c.restore();
}
function distance(r, x, y) {
  const dx = r.u - r.x,
    dy = r.v - r.y;
  const a = Math.max(
    0,
    Math.min(1, ((x - r.x) * dx + (y - r.y) * dy) / (dx * dx + dy * dy || 1)),
  );
  return Math.hypot(x - r.x - a * dx, y - r.y - a * dy);
}
export function specialEditor(
  p,
  { getThread, remember, update, paint, today },
) {
  p.special ??= [];
  const panel = document.createElement("section");
  panel.id = "specialControls";
  panel.hidden = true;
  panel.innerHTML = `<label>Special stitches<select id=operation>
 <option value=mark>Mark or unmark a detail</option>
 <option value=rise>Half cross ↗</option><option value=fall>Half cross ↘</option>
 <option value=quarter>Quarter cross · tap a corner</option><option value=back>Backstitch · two endpoints</option>
 <option value=knot>Knot · center</option><option value=erase>Remove a detail</option></select></label>
 <p id=instruction></p><button id=cancelLine hidden>Cancel line</button><div role=status id=feedback></div>
 <dialog id=which><h2>Choose a detail</h2><div id=hits></div><button id=cancelPick>Cancel</button></dialog>`;
  $("board").before(panel);
  let anchor = null;
  function clear() {
    anchor = null;
    $("cancelLine").hidden = true;
    $("feedback").textContent = "";
  }
  function reset() {
    clear();
    paint();
    const op = $("operation").value;
    $("instruction").textContent = ["mark", "erase"].includes(op)
      ? "Tap the line or knot. Select a thread to limit the choices. Full crosses stay unchanged."
      : "Select a thread above. " +
        (op === "back"
          ? "Tap two grid intersections."
          : op === "quarter"
            ? "Tap inside the square near the desired corner."
            : "Tap a square.") +
        " This adds to the chart. To replace a full cross, clear it first with Fix and All.";
  }
  $("operation").onchange = reset;
  $("cancelLine").onclick = reset;
  $("cancelPick").onclick = () => $("which").close();
  function inside(r) {
    const a = p.area;
    return (
      !a ||
      ([r.x, r.u].every((x) => x >= a.x && x <= a.x + a.w) &&
        [r.y, r.v].every((y) => y >= a.y && y <= a.y + a.h))
    );
  }
  function edit(index, op) {
    const old = p.special[index];
    remember(() => {
      if (op === "erase") p.special.splice(index, 0, old);
      else p.special[index] = old;
    });
    if (op === "erase") p.special.splice(index, 1);
    else {
      const next = { ...old, done: !old.done };
      if (next.done) next.date = today();
      else delete next.date;
      p.special[index] = next;
    }
    $("feedback").textContent =
      types[old.kind] +
      (op === "erase" ? " removed" : old.done ? " unmarked" : " completed");
    update();
  }
  function tap(x, y, size) {
    const op = $("operation").value,
      id = getThread(),
      msg = $("feedback");
    if (size < 20) {
      msg.textContent = "Zoom in to place details accurately.";
      return;
    }
    if (op === "mark" || op === "erase") {
      const hits = [];
      p.special.forEach((r, i) => {
        if (
          (!id || r.thread === id) &&
          inside(r) &&
          distance(r, x, y) <= Math.max(0.18, 10 / size)
        )
          hits.push(i);
      });
      if (!hits.length) {
        msg.textContent = "No matching detail here. Try All or zoom in.";
        return;
      }
      if (hits.length === 1) return edit(hits[0], op);
      $("hits").replaceChildren();
      for (const i of hits) {
        const r = p.special[i],
          b = document.createElement("button");
        b.textContent =
          types[r.kind] +
          " · " +
          p.threads[r.thread - 1].name +
          " · " +
          [r.x, r.y].join(",") +
          " → " +
          [r.u, r.v].join(",") +
          (r.done ? " ✓" : "");
        b.onclick = () => {
          $("which").close();
          edit(i, op);
        };
        $("hits").append(b);
      }
      $("which").showModal();
      return;
    }
    if (!id) {
      msg.textContent = "Choose a thread above first.";
      return;
    }
    const i = Math.floor(x),
      j = Math.floor(y);
    let r = {
      thread: id,
      kind: op,
      x: i + 0.5,
      y: j + 0.5,
      u: i + 0.5,
      v: j + 0.5,
      done: false,
    };
    if (op === "back") {
      let u = Math.round(x),
        v = Math.round(y);
      if (u < 0 || u > p.cols || v < 0 || v > p.rows) return;
      if (!anchor) {
        anchor = { x: u, y: v };
        $("cancelLine").hidden = false;
        msg.textContent = "Start set. Tap the other end.";
        paint();
        return;
      }
      if (anchor.x === u && anchor.y === v) {
        msg.textContent = "Choose a different endpoint.";
        return;
      }
      Object.assign(r, anchor, { u, v });
      clear();
    } else {
      if (i < 0 || j < 0 || i >= p.cols || j >= p.rows) return;
      if (op === "quarter") {
        r.u = Math.round(x);
        r.v = Math.round(y);
      }
      if (op === "rise" || op === "fall")
        Object.assign(r, {
          kind: "half",
          x: i,
          u: i + 1,
          y: j + Number(op === "rise"),
          v: j + Number(op === "fall"),
        });
    }
    if (!inside(r)) {
      msg.textContent = "Both ends must be inside the working area.";
      paint();
      return;
    }
    if (
      p.special.some(
        (t) =>
          t.kind === r.kind &&
          ((r.x === t.x && r.y === t.y && r.u === t.u && r.v === t.v) ||
            (r.x === t.u && r.y === t.v && r.u === t.x && r.v === t.y)),
      )
    ) {
      msg.textContent =
        "Already on the chart. Use Mark or remove it to change thread.";
      paint();
      return;
    }
    remember(() => p.special.pop());
    p.special.push(r);
    msg.textContent = types[r.kind] + " added · " + p.threads[id - 1].name;
    update();
  }
  return {
    tap,
    clear,
    show(on) {
      panel.hidden = !on;
      reset();
    },
    draw(c, x, y, s) {
      drawSpecial(p, c, x, y, s, getThread());
      if (anchor) {
        c.save();
        c.fillStyle = "#ee5d1e";
        c.beginPath();
        c.arc(x + s * anchor.x, y + s * anchor.y, 7, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    },
  };
}
