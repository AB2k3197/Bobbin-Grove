import { requirements } from "./supplies.js";
import { drawSpecial, tally } from "./special.js";
// Thread estimates are project-local. Never guess a brand code from a symbol.
const $ = (id) => document.getElementById(id);
export function day(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function forecast(dates, remaining, now = new Date()) {
  if (!remaining) return "Chart complete";
  let total = 0,
    days = 0,
    span = 0;
  for (let i = 0; i < 7; i++) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    const n = dates[day(date)] || 0;
    if (n) {
      days++;
      total += n;
      span = i + 1;
    }
  }
  if (days < 2)
    return "Finish estimate available after stitching on two days in a week.";
  const duration = Math.ceil((remaining * span) / total);
  const end = new Date(now);
  end.setDate(end.getDate() + duration);
  return (
    "Estimated finish " +
    end.toLocaleDateString() +
    " · " +
    (total / span).toFixed(1) +
    " stitches per day over " +
    span +
    " days, including breaks."
  );
}
export function metres(n, count, strands, extra) {
  // Front diagonals plus two grid widths of return travel, divided by 6 plies.
  return (
    ((((n * (2 * Math.SQRT2 + 2) * 0.0254) / count) * strands) / 6) *
    (1 + extra / 100)
  );
}
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function journal(p, save) {
  p.dates ??= {};
  p.kinds ??= {};
  const start = performance.now(),
    baseline = Object.keys(p.done).filter(k => p.dates[k]).length +
      (p.special || []).filter(r => r.done && r.date).length;
  const modal = document.createElement("dialog");
  modal.id = "logbook";
  modal.innerHTML = `<div class=row><h2>Project journal</h2><button id=closeLog>Close</button></div>
 <nav><button id=activityBtn>Activity</button><button id=stashBtn>Thread stash</button><button id=previewBtn>Preview</button></nav>
 <section id=activity><h3 id=today></h3><p id=session></p><p id=forecast></p><p id=typeReport></p><button id=printReport>Print progress report</button><h3>Daily progress</h3><div id=calendar></div><p>Counts show stitches still marked complete, by local date. Removing a mark removes it from its original day.</p></section>
 <section id=stash><h3>Floss for this project</h3><p>Enter the skeins set aside here. Use decimals for part skeins. Edit thread on the chart to set the correct floss codes.</p>
 <div class=grid2><label>Stitches per inch<input type=number id=fabric min=1 max=100 step=any></label><label>Strands<input type=number id=strands min=1 max=6></label><label>Extra allowance %<input type=number id=allowance min=0 max=300></label><label>Border per side (in)<input type=number id=margin min=0 max=100 step=any></label></div><p id=sizing></p>
 <p>Estimate for the whole chart using 8 m six-strand skeins. Allows two widths of return travel for full crosses, one for partials, twice the line length for backstitch and five widths per knot. Check against the pattern key. Actual use varies. Each symbol is budgeted separately.</p>
 <div id=supplies></div><h3>Shopping list</h3><div id=list></div><p><button id=buy>Save list as text</button></p></section>
 <section id=picture><p>Completed squares in the thread colors you assigned. Blank areas are unfinished or empty.</p><canvas id=pictureCanvas></canvas><button id=pictureExport>Save progress PNG</button></section>`;
  $("journal").after(modal);
  $("closeLog").onclick = () => modal.close();
  function tab(tab) {
    for (const [id, section] of [
      ["activityBtn", "activity"],
      ["stashBtn", "stash"],
      ["previewBtn", "picture"],
    ]) {
      $(section).hidden = tab !== section;
      $(id).classList.toggle("on", section === tab);
    }
  }
  function activity() {
    tab("activity");
    $("typeReport").textContent = p.overlay
      ? "Manual markers"
      : tally(p).description;
    $("printReport").onclick = () => {
      const report = document.createElement("section");
      report.id = "printable";
      report.innerText =
        p.name +
        "\n" +
        new Date().toLocaleDateString() +
        "\n" +
        [$("today"), $("typeReport"), $("forecast"), $("calendar")]
          .map((n) => n.innerText)
          .join("\n");
      if (!p.overlay) {
        preview();
        const img = document.createElement("canvas"),
          src = $("pictureCanvas");
        img.width = src.width;
        img.height = src.height;
        img.getContext("2d").drawImage(src, 0, 0);
        report.append(img);
        tab("activity");
      }
      modal.close();
      document.body.append(report);
      window.onafterprint = () => {
        report.remove();
        window.onafterprint = null;
      };
      window.print();
    };
    const dates = {},
      count = tally(p).done;
    let unknown = 0;
    for (const k in p.done) {
      let d = p.dates[k];
      if (!d) unknown++;
      else dates[d] = (dates[d] || 0) + 1;
    }
    for (const r of p.special || [])
      if (r.done) {
        if (!r.date) unknown++;
        else dates[r.date] = (dates[r.date] || 0) + 1;
      }
    const minutes = (performance.now() - start) / 60000,
      n = count - unknown - baseline;
    $("today").textContent = (dates[day()] || 0) + " stitched today";
    $("session").textContent =
      "Since opening this chart · " +
      n +
      " net marks in " +
      Math.floor(minutes) +
      " min. " +
      (minutes >= 1 && n > 0
        ? "Estimated pace " +
          Math.round((n * 60) / minutes) +
          " per hour, including idle time."
        : "Pace appears after one minute and a new stitch.");
    $("forecast").textContent = p.overlay
      ? "No finish estimate for manual markers."
      : forecast(dates, tally(p).total - count);
    $("calendar").innerText =
      [
        ...Object.keys(dates)
          .sort()
          .reverse()
          .map((d) => d + " · " + dates[d]),
        ...(unknown ? ["Earlier undated marks · " + unknown] : []),
      ].join("\n") || "No stitches marked yet.";
  }
  function preview() {
    tab("picture");
    const c = $("pictureCanvas"),
      ctx = c.getContext("2d"),
      s = Math.min(22, 2400 / Math.max(p.cols, p.rows));
    c.width = Math.ceil(p.cols * s);
    c.height = Math.ceil(p.rows * s);
    ctx.fillStyle = "#fbf8ee";
    ctx.fillRect(0, 0, c.width, c.height);
    for (let key in p.done) {
      let [x, y] = key.split(",").map(Number);
      ctx.fillStyle = p.threads[p.cells[key] - 1].color;
      ctx.fillRect(
        Math.floor(x * s),
        Math.floor(y * s),
        Math.max(1, Math.ceil(s) - Number(s > 8)),
        Math.max(1, Math.ceil(s) - Number(s > 8)),
      );
    }
    drawSpecial(p, ctx, 0, 0, s, 0, true);
    $("pictureExport").onclick = () =>
      c.toBlob((blob) => {
        if (blob) download(blob, "bobbin-progress.png");
      });
  }
  function supplies() {
    tab("stash");
    const settings = (p.floss ??= { fabric: 14, strands: 2, allowance: 20 });
    settings.margin ??= 3;
    const counts = p.threads.map(() => 0);
    for (let id of Object.values(p.cells)) counts[id - 1]++;
    for (const r of p.special || []) counts[r.thread - 1]++;
    function refresh() {
      const demand = requirements(p, settings);
      const measure = (n) =>
        (n / settings.fabric + 2 * settings.margin).toFixed(2);
      $("sizing").textContent =
        "Cut size including borders · " +
        measure(p.cols) +
        " × " +
        measure(p.rows) +
        " inches";
      let items = [];
      for (let t of p.threads) {
        let n = counts[t.id - 1];
        if (!n) continue;
        let needed = demand[t.id - 1] * 8;
        let missing = Math.ceil(needed / 8 - (t.owned || 0));
        $("need" + t.id).textContent =
          n + " stitches · ~" + needed.toFixed(2) + " m";
        if (missing > 0)
          items.push(
            t.name + " × " + missing + " skein" + (missing === 1 ? "" : "s"),
          );
      }
      $("list").innerText =
        items.join("\n") || "No additional skeins estimated.";
      $("buy").onclick = () =>
        download(
          new Blob(
            [
              p.name +
                "\nEstimated additional 8 m skeins\n" +
                $("list").innerText,
            ],
            { type: "text/plain" },
          ),
          "bobbin-shopping.txt",
        );
    }
    function bind(input, object, key) {
      input.value = object[key] ?? 0;
      input.oninput = () => {
        if (!input.validity.valid || !Number.isFinite(input.valueAsNumber))
          return;
        object[key] = input.valueAsNumber;
        refresh();
        save();
      };
      input.onchange = () => (input.value = object[key] ?? 0);
    }
    for (let key of ["fabric", "strands", "allowance", "margin"])
      bind($(key), settings, key);
    $("supplies").replaceChildren();
    for (let t of p.threads) {
      if (!counts[t.id - 1]) continue;
      const row = document.createElement("div");
      row.className = "stock";
      row.innerHTML =
        "<div><strong></strong><div></div></div><label>Owned<input type=number min=0 max=100000 step=any></label>";
      row.querySelector("strong").textContent = t.name;
      row.firstChild.lastChild.id = "need" + t.id;
      bind(row.querySelector("input"), t, "owned");
      $("supplies").append(row);
    }
    refresh();
  }
  $("journal").onclick = () => {
    $("stashBtn").hidden = $("previewBtn").hidden = !!p.overlay;
    activity();
    modal.showModal();
  };
  $("activityBtn").onclick = activity;
  $("stashBtn").onclick = supplies;
  $("previewBtn").onclick = preview;
}
