import { collection, picker, shade } from "./dmc.js";
import { inventory, stock, validateStock, restoreStock } from "./supplies.js";
import { specialEditor, tally, validSpecial } from "./special.js";
import { day, journal } from "./journal.js";
import { workstation, validExtras, reviewGroups } from "./stitch.js";
let practicing = false;
import { detect, read, raster, seam } from "./scan.js";
const $ = (id) => document.getElementById(id),
  view = $("view"),
  esc = (v) =>
    String(v)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll('"', "&quot;");
let db,
  project,
  watch,
  revision = 0;
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => ($("offline").textContent = "Ready offline"))
    .catch(() => ($("offline").textContent = "Offline setup failed"));
let req = indexedDB.open("grove", 1);
req.onupgradeneeded = () =>
  req.result.createObjectStore("charts", { keyPath: "id" });
req.onsuccess = () => {
  db = req.result;
  library();
};
req.onerror = () =>
  (view.innerText = "Storage unavailable. Enable website storage to start.");
function transaction(action, arg) {
  return new Promise((resolve, reject) => {
    let tx = db.transaction("charts", "readwrite"),
      r = tx.objectStore("charts")[action](arg);
    tx.oncomplete = () => resolve(r.result);
    tx.onabort = () => reject(tx.error);
  });
}
function save() {
  let n = ++revision;
  if (practicing) {
    $("note").textContent = "Practice · resets when you leave";
    return;
  }
  if ($("note")) $("note").textContent = "Saving…";
  project.updated = Date.now();
  transaction("put", project)
    .then(() => {
      if (n === revision && $("note"))
        $("note").textContent = "Saved on this device";
    })
    .catch(() => alert("Save failed. Export a backup now and check storage."));
}
function download(list, all = false) {
  const data = { grove: 1, list };
  if (all)
    try {
      data.shared = [...stock()];
    } catch {
      alert(
        "Shared stash unavailable. This backup will contain only projects.",
      );
    }

  let a = document.createElement("a");
  a.download = "bobbin-" + Date.now() + ".json";
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data)], {
      type: "application/json",
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function stats(p) {
  const { total: n, done: d } = tally(p);
  if (p.overlay) return d + " marked squares · Manual chart";
  return (
    d +
    " / " +
    n +
    " stitched · " +
    Math.round((d * 100) / (n || 1)) +
    '%<progress aria-label="Stitch completion" max="' +
    (n || 1) +
    '" value="' +
    d +
    '"></progress>'
  );
}
$("home").onclick = library;
async function removeProject(p) {
  if (!confirm('Delete “'+p.name+'” and its progress from this device? Other projects and exported backups stay unchanged. This cannot be undone.')) return;
  try {
    await transaction("delete",p.id);
    await library();
  } catch { alert("Could not finish deleting. Reopen Projects to check your library."); }
}
async function library() {
  lock?.release().catch(() => {});
  watch?.disconnect();
  view.classList.remove("contrast");
  project = null;
  window.scrollTo(0, 0);
  let list = await transaction("getAll");
  view.innerHTML =
    '<article><div><small>Stitch journal</small><h1>Pick up a thread</h1><p>New here? Try the flowers first. No file needed.</p><div class=row><button class=primary id=sample>Try a sample</button><button id=start>＋ Import chart</button></div></div><img src=garden.png alt=""></article><details class=help><summary>Start here · How to stitch, install and back up</summary><ol><li>Choose <strong>Try a sample</strong> for a practice chart. Tap a thread name to highlight its symbols. Tap All to see every thread.</li><li>In Mark mode, tap a matching square when you finish a stitch. A tick means done. Tap it again or choose Undo to reverse a mark. Pinch to zoom and drag to move. Fit brings the whole chart back.</li><li>Return to Projects and choose Import chart for your own PDF or picture. Check the grid, then choose Create project. Edits save on this device.</li></ol><p><strong>Install</strong> on an iPad with Safari → Share → Add to Home Screen. On Android use Chrome → Menu → Install app or Add to Home screen. Open the installed app online first and wait for Ready offline before importing your chart.</p><p><strong>Keep a copy.</strong> Choose Back up all, then save the file somewhere safe. Restore backup adds copies of your projects. Devices do not sync automatically.</p></details><h2>My projects</h2><div id=cards></div><p class=row><button id=dmcOpen>My DMC threads</button><button id=inventoryOpen>Shared stash</button><button id=backup>Back up all</button><button id=load>Restore backup</button></p>';
  $("start").onclick = () => $("files").click();
  $("sample").onclick = async () => {
    let img = new Image();
    img.src = "garden.png";
    await img.decode();
    let c = document.createElement("canvas").getContext("2d");
    c.canvas.width = c.canvas.height = 600;
    c.drawImage(img, 0, 0);
    let p = fresh("Marigold window");
    p.cols = p.rows = 15;
    let colors = {};
    for (let y = 0; y < 15; y++)
      for (let x = 0; x < 15; x++) {
        let color =
          "#" +
          Array.from(
            c.getImageData(8 + x * 40, 20 + y * 40, 1, 1).data.slice(0, 3),
          )
            .map((v) => v.toString(16).padStart(2, "0"))
            .join("");
        if (color === "#e6ebd7") continue;
        if (!colors[color])
          colors[color] = p.threads.push({
            id: p.threads.length + 1,
            name: ["Poppy", "Marigold", "Honey", "Spruce", "Clay"][
              p.threads.length
            ],
            color,
          });
        p.cells[x + "," + y] = colors[color];
      }
    editor(p, true);
  };
  $("dmcOpen").onclick=collection;
  $("inventoryOpen").onclick = () => {
    try {
      inventory(list);
    } catch {
      alert("Shared stash unavailable. Check device storage.");
    }
  };
  $("backup").onclick = () => download(list, true);
  $("load").onclick = () => $("restore").click();
  if (!list.length)
    $("cards").innerText =
      "Your own charts will appear here. The practice sample stays separate.";
  for (let p of list.sort((a, b) => b.updated - a.updated)) {
    let b = document.createElement("button");
    b.className = "card";
    b.innerHTML =
      "<small>" +
      p.cols +
      " × " +
      p.rows +
      "</small><br>" +
      esc(p.name) +
      "<p>" +
      stats(p) +
      "</p>" +
      p.threads.slice(0, 9).map(dot).join("");
    b.onclick = () => editor(p);
    const item = document.createElement("div"), remove = document.createElement("button");
    remove.textContent = "Delete project";
    remove.className = "deleteProject";
    remove.setAttribute("aria-label","Delete project "+p.name);
    remove.onclick = () => removeProject(p);
    item.append(b,remove);
    $("cards").append(item);
  }
}
function fresh(name) {
  return {
    id: crypto.randomUUID(),
    name,
    cells: {},
    done: {},
    threads: [],
    cols: 0,
    rows: 0,
  };
}
function dot(t) {
  return '<i style="background:' + t.color + '"></i>';
}
$("restore").onchange = async (e) => {
  try {
    let { grove, list, shared } = JSON.parse(await e.target.files[0].text());
    if (grove !== 1 || !Array.isArray(list) || (!list.length && !shared?.length)) throw Error();
    if (shared !== undefined) validateStock(shared);
    const names = new Set((await transaction("getAll")).map((x) => x.name));
    const nat = (n) => Number.isInteger(n) && n > 0 && n <= 10000;
    for (let p of list) {
      if (
        (p.dmc !== undefined && (p.dmc !== true || !p.threads.every(t =>
          (t.ink===undefined || (typeof t.ink==="string" && /^#[a-f0-9]{6}$/i.test(t.ink))) &&
          ((t.name === "Thread "+t.id && !t.symbol) ||
           (shade(t.name)?.name === t.name && shade(t.name)?.symbol === t.symbol && shade(t.name)?.color === t.color))))) ||
        (p.hints !== undefined && (!Array.isArray(p.hints) || p.hints.length > 256 ||
          !p.hints.every(h => typeof h.code === "string" && h.code.length <= 24 &&
          typeof h.symbol === "string" && h.symbol.length <= 2 && nat(h.page)))) ||
        (p.notes !== undefined && (typeof p.notes !== "string" || p.notes.length > 4000)) ||
        (p.area !== undefined && (!p.area || p.area.w < 1 || p.area.h < 1 ||
          p.area.x + p.area.w > p.cols || p.area.y + p.area.h > p.rows)) ||
        (p.overlay !== undefined && (!Array.isArray(p.overlay) ||
          p.overlay.some(a => a.cols < 1 || a.rows < 1 || a.x+a.cols > p.cols || a.y+a.rows > p.rows))) ||
        !validSpecial(p) ||
        !validExtras(p) ||
        !nat(p.cols) ||
        !nat(p.rows) ||
        typeof p.name !== "string" ||
        !Array.isArray(p.threads) ||
        !p.threads.every(
          (t, i) =>
            t.id === i + 1 &&
            typeof t.name === "string" &&
            /^#[a-f0-9]{6}$/i.test(t.color) &&
            (!t.thumb ||
              /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(t.thumb)),
        ) ||
        Array.isArray(p.cells) || Array.isArray(p.done) ||
        typeof p.cells !== "object" || typeof p.done !== "object" ||
        !Object.entries(p.cells).every(
          ([k, v]) =>
            /^(0|[1-9]\d*),(0|[1-9]\d*)$/.test(k) &&
            +k.split(",")[0] < p.cols &&
            +k.split(",")[1] < p.rows &&
            nat(v) &&
            v <= p.threads.length,
        ) ||
        !Object.keys(p.done).every((k) => Object.hasOwn(p.cells,k) && p.done[k] === true)
      )
        throw Error();
      if (!Number.isFinite(p.updated)) p.updated = Date.now();
      let label = p.name,
        index = 1;
      while (names.has(p.name)) p.name = label + " (restored " + index++ + ")";
      names.add(p.name);
      p.id = crypto.randomUUID();
    }
    await new Promise((resolve, reject) => {
      const tx = db.transaction("charts", "readwrite");
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      for (const item of list) tx.objectStore("charts").add(item);
    });
    if (shared?.length)
      try {
        restoreStock(shared);
      } catch {
        alert("Projects restored. The shared stash could not be imported.");
      }
    library();
  } catch {
    alert("Cannot restore. Check your Bobbin Grove backup and free space.");
  } finally {
    e.target.value = "";
  }
};
$("files").onchange = async (e) => {
  let files = Array.from(e.target.files);
  e.target.value = "";
  if (!files.length) return;
  let pages = [], groups = [], budget = 18000;
  view.innerText = "Reading locally…";
  $("home").disabled = true;
  try {
    for (let f of files)
      await raster(f, async (c, hints = []) => {
        const info={}, grid=detect(c,info), detected=info.axes===2;
        const item={hints,width:c.canvas.width,height:c.canvas.height,src:c.canvas.toDataURL(),grid,detected,axes:info.axes||0};
        const count=grid.cols*grid.rows;
        if ((files.length>1 || /pdf$/i.test(f.name)) && detected && count<=6000 && count<=budget) {
          budget-=count;
          const pattern={};
          try {
            read(c,grid,groups,pattern,{});
            item.pattern=pattern;
          } catch { /* Optional seam detection can fail on noisy scans. */ }
        }
        pages.push(item);
        c.canvas.width = 1;
        view.innerText = "Read " + pages.length + " pages…";
        await new Promise((r) => setTimeout(r, 10));
      });
    if (!pages.length) throw Error("The file has no pages.");
    if (pages.some(item=>item.detected))
      for (const item of pages) item.skip=!item.detected && (item.axes===0 || Math.min(item.grid.cols,item.grid.rows)<=2);
    setup(pages, files[0].name.replace(/\.[^.]+$/, ""));
  } catch (err) {
    alert("Could not open this chart. Choose an unlocked PDF or a clear PNG or JPEG, then try Import chart again. " + err.message);
    library();
  } finally {
    $("home").disabled = false;
  }
};
function setup(pages, name) {
  view.innerHTML = `<small>Chart setup</small><h2>Check the grid</h2>
  <p>Check that the teal lines follow the printed squares. Count spaces between lines, including blank squares.</p>
  <section id=multi>
    <label>Page to check<select id=page>${pages.map((_,i)=>'<option value="'+i+'">Page '+(i+1)+'</option>').join("")}</select></label>
    <button id=skip></button><p>Choose a page to preview it. Exclude covers and keys. You can include them again.</p>
    <p id=summaryMap></p><div id=map aria-live=polite></div>
  </section>
  <canvas id=preview aria-label="Pattern with detected grid in teal"></canvas>
  <p id=detected role=status></p>
  <div id=countsGrid class=grid2></div>
  <p id=cellHelp>Columns (X) count squares across this page. Rows (Y) count squares down. For a page 80 wide and 60 tall, enter 80 and 60.</p>
  <p id=gridLimit role=status tabindex=-1></p><p id=extent></p>
  <details id=advanced><summary>Advanced · manual correction</summary>
    <label>Project name<input id=name maxlength=150 value="${esc(name)}" aria-describedby=nameHelp></label>
    <p id=nameHelp>Defaults to the file name. Give it a familiar title, such as Garden sampler.</p>
    <h3>Grid edges</h3><div id=fields></div>
    <p id=edgeHelp></p>
    <section id=positions>
      <h3>Position on the combined chart</h3>
      <div class=grid2 id=offsets></div>
      <p id=offsetHelp>X offset counts squares before the left edge. Y offset counts squares above the top edge. The first page starts at 0, 0. After an 80-column page with two repeated columns, the page on its right starts at 78, 0.</p>
      <section id=placement hidden><label>Overlap (stitches)<input type=number min=0 step=1 id=overlap aria-describedby=joinHelp></label>
      <p id=joinHelp>How many columns or rows repeat along the join? Use 0 for none or 2 for two repeated lines of squares. Tap Right or Below to place this page beside the previous included page.</p>
      <div class=row><button id=right>Right →</button><button id=below>Below ↓</button></div></section>
      <p><button id=stack>Stack included</button> Places all included pages one below another with no overlap.</p>
    </section>
    <button id=manual>Use manual markers</button>
    <p>For difficult scans, keep the page images and mark squares yourself. This mode has no estimated total and includes images in backups.</p>
  </details>
  <p><button class=primary id=build>Create project</button></p>
  <p>Symbols and colors are grouped automatically. Check the result against your key before stitching.</p>`;
  $("multi").hidden = $("positions").hidden = pages.length===1;
  let page, c, token = 0;
  function arrange() {
    let prior, bottom=0;
    pages.forEach((item,i) => {
      const g=item.grid;
      let status="Excluded";
      item.uncertain=false;
      if (!item.skip) {
        if (item.placed) status="Manual position";
        else {
          const match=prior && seam(prior,item);
          item.overlap=match?.n || 0;
          if (match) {
            g.x=prior.grid.x+(match.across ? prior.grid.cols-match.n : 0);
            g.y=prior.grid.y+(match.across ? 0 : prior.grid.rows-match.n);
            status=(match.across ? "Right of" : "Below")+" page "+(pages.indexOf(prior)+1)+" · "+match.n+" repeated "+(match.across?"columns":"rows");
          } else {
            g.x=0; g.y=bottom;
            item.uncertain=!!prior;
            status=prior ? "Check position · stacked below, no reliable match" : "Start";
          }
        }
        if (!item.detected && !item.edited) status+=" · check grid";
        bottom=Math.max(bottom,g.y+g.rows);
        prior=item;
      } else if (!item.detected) status+=" · no clear grid";
      item.status=status;
      $("page").options[i].textContent="Page "+(i+1)+(item.skip?" · excluded":"");
    });
    const skipped=pages.filter(item=>item.skip).length;
    $("summaryMap").textContent=skipped+" excluded · Check every page. Use Advanced to adjust positions.";
    $("map").replaceChildren(...pages.map((item,i)=>{
      const line=document.createElement("div");
      line.textContent="Page "+(i+1)+" · "+item.status;
      return line;
    }));
  }
  arrange();
  $("page").value=String(Math.max(0,pages.findIndex(item=>!item.skip)));
  async function load() {
    let n = ++token;
    page = pages[+$("page").value];
    for (const id of ["fields","countsGrid","offsets"]) $(id).replaceChildren();
    $("build").disabled=$("manual").disabled=true;
    $("placement").hidden = true;
    let img = new Image();
    img.src = page.src;
    await img.decode();
    if (n !== token || !$("preview")) return;
    c = document.createElement("canvas").getContext("2d");
    c.canvas.width = img.width;
    c.canvas.height = img.height;
    c.drawImage(img, 0, 0);
    $("placement").hidden = page.skip || !previous();
    $("skip").textContent = page.skip ? "Include page" : "Exclude page";
    $("build").disabled=$("manual").disabled=false;
    $("overlap").value=page.draft ?? page.overlap ?? 0;
    $("overlap").oninput=()=>page.draft=$("overlap").value;
    $("edgeHelp").textContent="This preview uses "+img.width+" × "+img.height+" pixels. Left and Right are measured from the left of the image. Top and Bottom are measured from the top. For a grid starting 20 pixels in and 300 pixels wide, use Left 20 and Right 320.";
    for (let [k, v] of Object.entries(page.grid)) {
      let l = document.createElement("label");
      l.textContent =
        { x: "X offset", y: "Y offset", cols: "Columns" }[k] ||
        k[0].toUpperCase() + k.slice(1);
      let input = document.createElement("input");
      input.type = "number";
      const count=k==="cols"||k==="rows", position=k==="x"||k==="y";
      input.min = count ? 1 : 0;
      input.step=1;
      input.inputMode="numeric";
      input.setAttribute("aria-describedby",count?"cellHelp":position?"offsetHelp":"edgeHelp");
      input.value = v;
      input.oninput = () => {
        page.grid[k] = input.valueAsNumber;
        if (position) page.placed=true;
        else page.edited=true;
        arrange();
        $("overlap").value=page.draft ?? page.overlap ?? 0;
        if (!position) {
          const fields=$("offsets").querySelectorAll("input");
          fields[0].value=page.grid.x;
          fields[1].value=page.grid.y;
        }
        draw();
      };
      l.append(input);
      $(count?"countsGrid":position?"offsets":"fields").append(l);
    }
    draw();
  }
  function previous() {
    return pages
      .slice(0, +$("page").value)
      .reverse()
      .find((a) => !a.skip)?.grid;
  }
  function join(horizontal) {
    const prior = previous(),
      g = page.grid,
      n = $("overlap").valueAsNumber;
    if (!prior) return;
    const max = horizontal
      ? Math.min(g.cols, prior.cols)
      : Math.min(g.rows, prior.rows);
    if (!Number.isInteger(n) || n < 0 || n >= max)
      return alert("Use an overlap from 0 to " + (max - 1) + " stitches.");
    if (page.placed && !confirm("Replace this page’s manual position?")) return;
    page.placed=true;
    page.overlap=n; delete page.draft;
    g.x = prior.x + (horizontal ? prior.cols - n : 0);
    g.y = prior.y + (horizontal ? 0 : prior.rows - n);
    arrange();
    load();
  }
  $("right").onclick = () => join(true);
  $("below").onclick = () => join(false);
  function dimensions(item) {
    const {left,right,top,bottom,x,y,cols,rows}=item.grid;
    const fail=text=>({bad:true,text});
    if (!Object.values(item.grid).every(v=>Number.isSafeInteger(v)&&v>=0) || !cols || !rows)
      return fail("Enter whole numbers. Counts must be at least 1. Edges and offsets must be zero or more.");
    const w=right-left,h=bottom-top;
    if (w<=0 || h<=0 || right>item.width || bottom>item.height)
      return fail("Open Advanced. Keep edges inside "+item.width+" × "+item.height+" pixels. Right must exceed Left, and Bottom must exceed Top.");
    if (x>=10000 || y>=10000)
      return fail("Reduce the page offsets in Advanced. The whole pattern must fit within 10,000 × 10,000 squares.");
    const across=Math.min(10000-x,Math.floor(w/3)),down=Math.min(10000-y,Math.floor(h/3));
    const text="Crop "+w+" × "+h+" pixels · maximum "+across+" columns and "+down+" rows.";
    if (cols+x>10000 || rows+y>10000)
      return fail(text+" Reduce offsets or counts to fit the 10,000-square limit per axis.");
    if (cols>across || rows>down)
      return fail(text+" For "+cols+" × "+rows+" you need at least "+(3*cols)+" × "+(3*rows)+" pixels inside the grid. Correct the counts or crop, or use a clearer chart split into pages. Three pixels per square is only a minimum, not a guarantee of accuracy.");
    return {bad:false,text:text+" Use the printed counts, even if smaller."};
  }
  function draw() {
    let width = 0,
      height = 0,
      included = 0;
    for (const { grid: g, skip } of pages)
      if (!skip) {
        width = Math.max(width, g.x + g.cols);
        height = Math.max(height, g.y + g.rows);
        included++;
      }
    const invalid=pages.findIndex(item=>!item.skip && dimensions(item).bad);
    const status=dimensions(page);
    $("gridLimit").hidden=page.skip;
    $("gridLimit").textContent=status.text;
    $("gridLimit").classList.toggle("invalid",status.bad);
    $("extent").textContent=invalid>=0 ? "Check page "+(invalid+1)+" before creating the project." :
      included ? included+" included · Combined grid "+width+" × "+height : "Include at least one chart page.";
    let a = $("preview"),
      ctx = a.getContext("2d"),
      { left, right, top, bottom, cols, rows } = page.grid;
    a.width = c.canvas.width;
    a.height = c.canvas.height;
    ctx.drawImage(c.canvas, 0, 0);
    ctx.fillStyle = "#00d9bf99";
    let s = Math.max(1, a.width / 600);
    for (let i = 0; i <= Math.min(cols, 1000); i++)
      ctx.fillRect(left + ((right - left) * i) / cols, top, s, bottom - top);
    for (let i = 0; i <= Math.min(rows, 1000); i++)
      ctx.fillRect(left, top + ((bottom - top) * i) / rows, right - left, s);
    a.style.opacity = page.skip ? 0.3 : 1;
    $("detected").textContent=page.skip ? "Excluded. Choose Include page if this is a chart." :
      !page.detected ? "No regular grid detected. Import chart reads existing stitch charts. It cannot turn a photograph into a pattern. For a printed grid, enter the counts and adjust edges in Advanced." :
      page.edited ? "Manual grid · check the teal lines." : "Grid detected · check the counts for this page.";
  }
  $("page").onchange = load;
  $("skip").onclick = () => {
    page.skip = !page.skip;
    arrange();
    load();
  };
  $("stack").onclick = () => {
    if (!confirm("Replace all included page positions with one vertical stack and no overlap?")) return;
    let y = 0;
    for (let p of pages)
      if (!p.skip) {
        p.placed=true; p.overlap=0; delete p.draft;
        p.grid.x = 0;
        p.grid.y = y;
        y += p.grid.rows;
      }
    arrange();
    load();
  };
  load();
  $("manual").onclick = () => build(true);
  $("build").onclick = () => build(false);
  async function build(manual) {
    const invalid=pages.findIndex(a=>!a.skip && dimensions(a).bad);
    if (invalid>=0) {
      $("page").value=String(invalid);
      await load();
      $("gridLimit").focus();
      $("gridLimit").scrollIntoView({block:"center"});
      return;
    }
    const unclear=pages.flatMap((a,i)=>!a.skip && (a.uncertain || !a.detected) ? [i+1] : []);
    if (unclear.length && !confirm("Check page(s) "+unclear.join(", ")+". Only proceed with an existing stitch chart. Check the teal grid and any stacked pages in Advanced. Continue with these settings?")) return;
    let p = fresh($("name").value.trim() || "Untitled chart");
    p.review = {};
    const seen = new Set();
    if (!manual) p.hints = pages.flatMap(a => a.hints).filter(h => {
      const key = JSON.stringify(h);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0,256);
    if (manual) {
      p.overlay = [];
      p.threads.push({ id: 1, name: "Marker", color: "#15795d" });
    }
    $("manual").disabled = $("build").disabled = $("home").disabled = true;
    try {
      for (let [i, a] of pages.entries()) {
        if (a.skip) continue;
        let img = new Image();
        img.src = a.src;
        await img.decode();
        let g = a.grid,
          { left, right, top, bottom, cols, rows, x, y } = g;
        const status=dimensions(a);
        if (status.bad) throw Error("Page "+(i+1)+": "+status.text);
        let ctx = document.createElement("canvas").getContext("2d");
        ctx.canvas.width = img.width;
        ctx.canvas.height = img.height;
        ctx.drawImage(img, 0, 0);
        if (manual) {
          ctx.canvas.width = right - left;
          ctx.canvas.height = bottom - top;
          ctx.drawImage(img, -left, -top);
          p.overlay.push({
            x,
            y,
            cols,
            rows,
            src: ctx.canvas.toDataURL("image/jpeg", 0.92),
          });
        } else read(ctx, g, p.threads, p.cells, p.review);
        ctx.canvas.width = 1;
        p.cols = Math.max(x + cols, p.cols);
        p.rows = Math.max(y + rows, p.rows);
      }
      if (!p.cols) throw Error("Include at least one page.");
      reviewGroups(p);
      p.threads = p.threads.map(({ id, name, color, thumb }) => ({
        id,
        name,
        color,
        thumb,
      }));
      if (!manual) {
        p.dmc=true;
        for (const thread of p.threads) thread.ink=thread.color;
      }
      editor(p);
    } catch (err) {
      alert(err.message);
      $("manual").disabled = $("build").disabled = false;
    } finally {
      $("home").disabled = false;
    }
  }
}
function editor(p, practice = false) {
  window.scrollTo(0, 0);
  project = p;
  practicing = practice;
  view.innerHTML =
    "<div class=row><h2 id=title>" +
    esc(p.name) +
    '</h2><span id=note></span></div><div id=coach role=status hidden></div><div id=stats></div><div id=unmapped hidden></div><nav id=threads aria-label="Filter by thread"></nav><div class=row><button id=edit>Edit thread</button><button id=new>＋ Thread</button><button id=fit>Fit</button><button id=minus aria-label="Zoom out">−</button><button id=plus aria-label="Zoom in">＋</button></div><div id=controls class=row></div><canvas id=board tabindex=0 aria-label="Stitch chart. Arrow keys move. Enter or Space uses the selected tool. Escape clears the cursor."></canvas><nav id=modes></nav><div id=hint role=status></div><details><summary>Project details & backup</summary><p id=typeTotals></p><div id=counts></div><p class=row><button id=export>Export chart</button><button id=share hidden>Share a copy</button><button id=rename>Rename</button><button id=delete>Delete</button></p></details><dialog id=dialog><h2>Thread key</h2><p>Compare the printed symbol with the thread key on your pattern. Check the brand and number before applying.</p><div id=keySample></div><label id=fromPdf hidden>Suggestions from PDF text<select id=suggest></select></label><label>Name or floss code<input id=code maxlength=80></label><p><label>Custom chart symbol (optional)<input id=symbol maxlength=8 placeholder="Use original symbol"></label></p><p><label>Thread color<input id=color type=color style="width:120px;padding:3px"></label></p><section id=group hidden><label>Reassign all these stitches<select id=target></select></label><p><button id=move>Move stitches</button></p></section><button id=cancel>Cancel</button> <button class=primary id=apply>Apply</button></dialog>';
  const a = $("board"),
    ctx = a.getContext("2d"),
    points = new Map(),
    history = [];
  let active = 0,
    mode = "Mark",
    size,
    tx,
    ty,
    w,
    h,
    tap,
    cursor = null, images = {};
  const desk = practice
    ? null
    : workstation(p, {
        save,
        paint,
        active: () => active,
        matches,
        select(id) {
          active = id;
          palette();
          paint();
        },
        center(x, y) {
          size = Math.max(size, 48);
          tx = w / 2 - size * (x + 0.5);
          ty = h / 2 - size * (y + 0.5);
          paint();
          a.scrollIntoView({ block: "nearest" });
        },
        setMode(name) {
          mode = name;
          modes();
        },
        changeCell(k, id, flag) {
          history.push([[k, p.cells[k], p.done[k], flag, p.dates[k]]]);
          if (id) p.cells[k] = id;
          else {
            delete p.cells[k];
            delete p.done[k];
            delete p.dates[k];
          }
          update();
        },
      });
  if (p.overlay) {
    $("edit").hidden = $("new").hidden = true;
  }
  p.dates ??= {};
  const special =
    practice || p.overlay
      ? null
      : specialEditor(p, {
          getThread: () => active,
          update,
          paint,
          today: day,
          remember(fn) {
            history.push(fn);
            if (history.length > 200) history.shift();
          },
        });
  if (!practice) journal(p, save);
  if (p.dmc) {
    $("dialog").querySelector("p").textContent="Compare the printed symbol with your pattern key. Choose a solid DMC shade, then Apply.";
    $("hint").insertAdjacentHTML("afterend",'<details id=keyLegend><summary>Symbol legend · DMC</summary><p>Tap an entry to edit. The original printed symbol appears beside its assigned mark. Repeated codes share a symbol. Each button edits its own source group.</p><div id=keyRows></div></details>');
  }
  if (practice) {
    $("coach").hidden = false;
    $("board").classList.add("practice");
    view.querySelector("details").hidden = true;
    $("edit").hidden = $("new").hidden = true;
  }
  function coach() {
    if (!practice) return;
    $("coach").textContent = Object.keys(p.done).length
      ? "3 of 3 · A tick means done. Try Undo below the chart, or choose Projects to finish practice."
      : active
        ? "2 of 3 · Tap a bright " +
          p.threads[active - 1].name +
          " square to mark a stitch. The faded squares are locked."
        : "1 of 3 · Tap Poppy below to highlight its stitches. Swipe the thread names for more colors.";
  }
  function palette() {
    coach();
    let pos = $("threads").scrollLeft;
    const unknown = p.threads.filter((t) => /^Thread \d+$/.test(t.name)).length;
    $("unmapped").hidden = practice || !!p.overlay || !unknown;
    $("unmapped").textContent =
      unknown +
      " unmapped";
    if (unknown && !practice && !p.overlay) {
      const find = document.createElement("button");
      find.textContent = "Find unmapped →";
      find.onclick = () => {
        const thread = p.threads.slice(active).concat(p.threads.slice(0,active))
          .find(t => /^Thread \d+$/.test(t.name));
        active = thread.id;
        special?.clear();
        desk.reset();
        palette();
        paint();
        $("threads").children[active].scrollIntoView({inline:"nearest",block:"nearest"});
        details(thread);
      };
      $("unmapped").append(" ", find);
    }
    $("threads").innerHTML =
      "<button>All</button>" +
      p.threads
        .map(
          (t) =>
            "<button>" +
            dot(t) +
            (t.symbol
              ? esc(t.symbol) + " "
              : t.thumb
                ? '<img alt="" src="' + t.thumb + '">'
                : "") +
            esc(t.name) +
            "</button>",
        )
        .join("");
    Array.from($("threads").children).forEach((b, i) => {
      b.classList.toggle("on", i === active);
      b.setAttribute("aria-pressed",String(i === active));
      b.onclick = () => {
        desk?.reset();
        special?.clear();
        const keepFocus = document.activeElement === b;
        active = i;
        palette();
        if (keepFocus) $("threads").children[i].focus({preventScroll:true});
        paint();
      };
    });
    if (p.dmc) {
      $("keyRows").replaceChildren(...p.threads.map(t=>{
        const button=document.createElement("button");
        if(t.thumb) {
          const img=new Image(32,32);img.src=t.thumb;img.alt="Original symbol";
          button.append(img);
        }
        const s=shade(t.name);
        button.append(s ? s.symbol+" · "+t.name+" · "+s.label : t.name+" · unmapped");
        button.onclick=()=>{ $("threads").children[t.id].click(); details(t); };
        return button;
      }));
    }
    $("threads").scrollLeft = pos;
    $("edit").disabled = !active;
  }
  function details(t) {
    $("keySample").replaceChildren();
    if (t?.thumb) {
      const img = new Image(52,52);
      img.src = t.thumb;
      img.alt = "Chart symbol";
      $("keySample").append(img);
    }
    const hints=(p.hints||[]).filter(h=>!p.dmc||shade(h.code));
    $("fromPdf").hidden = !hints.length;
    $("suggest").replaceChildren(new Option("Choose or type below",""),
      ...hints.map(h => new Option((h.symbol ? h.symbol + " → " : "") + h.code + " · p. " + h.page,h.code)));
    $("suggest").onchange = () => {
      if ($("suggest").value) $("code").value = $("suggest").value;
    };
    $("symbol").value = t?.symbol || "";
    $("code").value = t?.name || "";
    $("color").value = t?.color || "#bd5738";
    const keys = t
      ? Object.keys(p.cells).filter((k) => p.cells[k] === t.id)
      : [];
    const lines = t ? (p.special || []).filter((r) => r.thread === t.id) : [];
    $("group").hidden = !(keys.length + lines.length) || p.threads.length < 2;
    $("target").replaceChildren(
      ...p.threads.filter((u) => u !== t).map((u) => new Option(u.name, u.id)),
    );
    $("move").onclick = () => {
      const dest = +$("target").value;
      if (
        !dest ||
        !(keys.length + lines.length) ||
        !confirm(
          "Move " +
            (keys.length + lines.length) +
            " stitches to " +
            p.threads[dest - 1].name +
            "? Completion marks stay in place.",
        )
      )
        return;
      const moved = lines.map((r) => p.special.indexOf(r));
      history.push(() => {
        for (const k of keys) p.cells[k] = t.id;
        for (const i of moved) p.special[i].thread = t.id;
      });
      for (const r of lines) r.thread = dest;
      if (history.length > 200) history.shift();
      for (const k of keys) p.cells[k] = dest;
      active = dest;
      $("dialog").close();
      palette();
      update();
    };
    if (p.dmc) picker(t);
    $("dialog").showModal();
    $("apply").onclick = () => {
      const chosen=p.dmc && shade($("code").value);
      if(p.dmc && $("code").value.trim() && !chosen)
        return alert("Choose a listed DMC solid cotton code or leave this symbol unmapped.");
      if (t) {
        const before = {name:t.name, color:t.color, symbol:t.symbol};
        history.push(() => { Object.assign(t,before); palette(); });
        if (history.length > 200) history.shift();
      }
      if (!t) {
        t = { id: p.threads.length + 1 };
        p.threads.push(t);
      }
      t.name = $("code").value.trim() || "Thread " + t.id;
      t.symbol = $("symbol").value.trim();
      t.color = $("color").value;
      if (p.dmc) {
        t.name=chosen?.name || "Thread "+t.id;
        t.symbol=chosen?.symbol || "";
        t.color=chosen?.color || t.ink || "#697773";
      }
      active = t.id;
      $("dialog").close();
      palette();
      update();
    };
  }
  $("cancel").onclick = () => $("dialog").close();
  $("edit").onclick = () => details(p.threads[active - 1]);
  $("new").onclick = () => details();
  $("delete").onclick = () => removeProject(p);
  $("rename").onclick = () => {
    let name = prompt("Project name", p.name);
    if (name?.trim()) {
      $("title").textContent = p.name = name;
      save();
    }
  };
  $("export").onclick = () => download([p]);
  if (
    navigator.canShare &&
    navigator.share &&
    navigator.canShare({
      files: [new File(["{}"], "chart.json", { type: "application/json" })],
    })
  ) {
    $("share").hidden = false;
    $("share").onclick = async () => {
      if (
        !confirm(
          "Share a private copy including chart data, progress and any scan images? Only share where you have permission.",
        )
      )
        return;
      const file = new File(
        [JSON.stringify({ grove: 1, list: [p] })],
        "bobbin-chart.json",
        { type: "application/json" },
      );
      try {
        await navigator.share({ files: [file] });
      } catch (e) {
        if (e.name !== "AbortError")
          alert("Could not share. Choose Export chart to save a copy.");
      }
    };
  }
  function update() {
    coach();
    desk?.refresh();
    $("stats").innerHTML = stats(p);
    let counts = p.threads.map(() => [0, 0]);
    for (let k in p.cells) {
      let pair = counts[p.cells[k] - 1];
      pair[1]++;
      if (p.done[k]) pair[0]++;
    }
    for (const r of p.special || []) {
      const pair = counts[r.thread - 1];
      pair[1]++;
      if (r.done) pair[0]++;
    }
    $("typeTotals").textContent = p.overlay
      ? "Manual markers"
      : tally(p).description;
    $("counts").innerHTML =
      p.cols +
      " columns × " +
      p.rows +
      " rows" +
      p.threads
        .map(
          (t, i) =>
            "<div>" +
            dot(t) +
            esc(t.name) +
            " · " +
            counts[i].join(" / ") +
            "</div>",
        )
        .join("");
    save();
    paint();
  }
  function fit() {
    w = a.clientWidth;
    h = a.clientHeight;
    let d = Math.min(devicePixelRatio, 2);
    a.width = w * d;
    a.height = h * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    size = Math.min((w - 24) / p.cols, (h - 24) / p.rows, 68);
    tx = (w - size * p.cols) / 2;
    ty = (h - size * p.rows) / 2;
    paint();
  }
  function paint() {
    if (!w) return;
    ctx.clearRect(0, 0, w, h);
    desk?.backdrop(ctx, tx, ty, size);
    ctx.font = "bold " + size * 0.56 + "px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let x0 = Math.max(0, Math.floor(-tx / size)),
      y0 = Math.max(0, Math.floor(-ty / size)),
      x1 = Math.min(p.cols, Math.ceil((w - tx) / size)),
      y1 = Math.min(p.rows, Math.ceil((h - ty) / size));
    function cell(key, id) {
      let [x, y] = key.split(",").map(Number),
        u = tx + x * size,
        v = ty + y * size,
        t = p.threads[id - 1];
      if (!t) return;
      ctx.globalAlpha = active && !matches(active,id) ? 0.15 : 1;
      if (p.overlay) {
        ctx.fillStyle = "#00b96d88";
        ctx.fillRect(u, v, size, size);
        return;
      }
      ctx.fillStyle = p.contrast ? (p.done[key] ? "#111" : "#ffde34") : t.color;
      ctx.fillRect(u, v, Math.max(1, size), Math.max(1, size));
      if (size >= 9) {
        let done = p.done[key],
          img = images[id];
        if (!done && !t.symbol && img?.naturalWidth)
          ctx.drawImage(
            img,
            u + 0.11 * size,
            v + 0.11 * size,
            0.78 * size,
            0.78 * size,
          );
        else {
          ctx.fillStyle = "white";
          ctx.strokeStyle = "#173f37";
          ctx.lineWidth = Math.max(1, size * 0.07);
          let symbol = done
            ? "✓"
            : t.symbol ||
              (id === 1
                ? "×"
                : id === 2
                  ? "○"
                  : id === 3
                    ? "+"
                    : id === 4
                      ? "◇"
                      : String(id));
          if (p.dmc && t.symbol && !done) {
            const [r,g,b]=[1,3,5].map(i=>parseInt(t.color.slice(i,i+2),16)/255)
              .map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
            ctx.fillStyle=p.contrast || .2126*r+.7152*g+.0722*b>.179?"#000":"#fff";
          } else ctx.strokeText(symbol, u + size / 2, v + size / 2, size * 0.9);
          ctx.fillText(symbol, u + size / 2, v + size / 2, size * 0.9);
        }
      }
      if (p.done[key]) {
        ctx.fillStyle = "#14302b66";
        ctx.fillRect(u, v, size, size);
      }
      ctx.globalAlpha = 1;
    }
    if (size < 3) {
      for (let k in p.cells) cell(k, p.cells[k]);
      special?.draw(ctx, tx, ty, size);
      desk?.outline(ctx, tx, ty, size);
      return;
    }
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        let key = x + "," + y;
        if (p.cells[key]) cell(key, p.cells[key]);
      }
    for (let i = x0; i <= x1; i++) {
      ctx.fillStyle = i % 10 ? "#34584b30" : "#173f3799";
      ctx.fillRect(tx + size * i, ty, 1, p.rows * size);
    }
    for (let i = y0; i <= y1; i++) {
      ctx.fillStyle = i % 10 ? "#34584b30" : "#173f3799";
      ctx.fillRect(tx, ty + size * i, p.cols * size, 1);
    }
    special?.draw(ctx, tx, ty, size);
    desk?.outline(ctx, tx, ty, size);
    if (cursor && document.activeElement === a) {
      ctx.save();
      for (const [line,color] of [[5,"white"],[3,"#111"]]) {
        ctx.lineWidth = line;
        ctx.strokeStyle = color;
        ctx.strokeRect(tx+cursor.x*size,ty+cursor.y*size,size,size);
      }
      ctx.restore();
    }
  }
  function zoom(x, y, f, dx = 0, dy = 0) {
    let s = Math.min(
      140,
      Math.max(Math.min(68, w / p.cols, h / p.rows) * 0.5, size * f),
    );
    tx = x + dx - ((x - tx) * s) / size;
    ty = y + dy - ((y - ty) * s) / size;
    size = s;
    paint();
  }
  $("plus").onclick = () => zoom(w / 2, h / 2, 1.5);
  $("minus").onclick = () => zoom(w / 2, h / 2, 0.67);
  $("fit").onclick = fit;
  a.onwheel = (e) => {
    e.preventDefault();
    zoom(e.offsetX, e.offsetY, Math.exp(-0.002 * e.deltaY));
  };
  function matches(i,j) {
    return i===j || (p.dmc && p.threads[i-1]?.symbol && p.threads[i-1].name===p.threads[j-1]?.name);
  }
  function change(x, y) {
    if (mode === "Special")
      return special.tap((x - tx) / size, (y - ty) / size, size);
    x = Math.floor((x - tx) / size);
    y = Math.floor((y - ty) / size);
    if (x < 0 || y < 0 || x >= p.cols || y >= p.rows) return;
    if (desk && !desk.within(x, y)) {
      $("hint").textContent =
        "Outside working area. Choose Area active to change it.";
      return;
    }
    if (size < 10) {
      $("hint").textContent = "Zoom in to mark accurately.";
      return;
    }
    let k = x + "," + y,
      id = p.cells[k],
      group = [];
    function set(key, next, done) {
      group.push([key, p.cells[key], p.done[key], null, p.dates[key]]);
      if (done && !p.done[key]) p.dates[key] = day();
      else if (!done) delete p.dates[key];
      if (next) p.cells[key] = next;
      else delete p.cells[key];
      if (done) p.done[key] = true;
      else delete p.done[key];
    }
    if (p.overlay) set(k, id ? 0 : 1, !id);
    else if (mode === "Fix") set(k, active, false);
    else if (id && (!active || matches(active,id))) {
      if (mode === "Run") {
        let l = x;
        while (
          (!desk || desk.within(l - 1, y)) &&
          p.cells[l - 1 + "," + y] === id
        )
          l--;
        while ((!desk || desk.within(l, y)) && p.cells[l + "," + y] === id)
          set(l++ + "," + y, id, true);
      } else set(k, id, !p.done[k]);
    }
    if (group.length) {
      desk?.mark(k);
      history.push(group);
      if (history.length > 200) history.shift();
      update();
      $("hint").textContent =
        "Row " +
        (y + 1) +
        " · Column " +
        (x + 1) +
        " · " +
        (p.threads[p.cells[k] - 1]?.name || "Blank");
    }
  }
  // Arrow keys only move the focus ring. A separate key applies the current tool.
  a.onblur = () => { cursor = null; paint(); };
  a.onkeydown = e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const step = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    const act = e.key === "Enter" || e.key === " ";
    if (!Object.hasOwn(step,e.key) && !act && e.key !== "Escape") return;
    e.preventDefault();
    if (e.key === "Escape") { cursor=null; paint(); return; }
    if (act && e.repeat) return;
    if (!cursor) {
      let first;
      for (const k in p.cells) {
        if (active && !matches(active,p.cells[k])) continue;
        const [x,y] = k.split(",").map(Number);
        if (!desk || desk.within(x,y)) { first = {x,y}; break; }
      }
      cursor = first || {x:p.area?.x || 0,y:p.area?.y || 0};
    } else if (act) {
      if (mode === "Special") { $("hint").textContent = "Use touch or a pointer for special stitch positions."; return; }
      change(tx+(cursor.x+.5)*size,ty+(cursor.y+.5)*size);
    } else {
      const [dx,dy] = step[e.key];
      cursor.x = Math.max(0,Math.min(p.cols-1,cursor.x+dx));
      cursor.y = Math.max(0,Math.min(p.rows-1,cursor.y+dy));
    }
    const {x,y} = cursor, k = x+","+y;
    size = Math.max(size,32);
    tx = w/2-(x+.5)*size;
    ty = h/2-(y+.5)*size;
    paint();
    $("hint").textContent = "Row "+(y+1)+" · Column "+(x+1)+" · "+
      (p.threads[p.cells[k]-1]?.name || "Blank")+(p.done[k] ? " · finished" : "")+
      (desk && !desk.within(x,y) ? " · outside working area" : "");
  };
  a.onpointerdown = (e) => {
    if (cursor) { cursor=null; paint(); }
    if (e.button !== 0) return;
    a.setPointerCapture(e.pointerId);
    let pt = [e.offsetX, e.offsetY];
    points.set(e.pointerId, pt);
    tap = points.size === 1 ? pt : null;
  };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  a.onpointermove = (e) => {
    let old = points.get(e.pointerId);
    if (!old) return;
    let pt = [e.offsetX, e.offsetY];
    if (tap && dist(pt, tap) < 6) return;
    tap = null;
    points.set(e.pointerId, pt);
    if (points.size === 1) {
      tx += pt[0] - old[0];
      ty += pt[1] - old[1];
      paint();
    }
    if (points.size === 2) {
      let other = [...points.values()].find((v) => v !== pt);
      // Anchor the chart to the midpoint even during a parallel two-finger pan.
      zoom(
        (old[0] + other[0]) / 2,
        (old[1] + other[1]) / 2,
        dist(pt, other) / Math.max(1, dist(old, other)),
        (pt[0] - old[0]) / 2,
        (pt[1] - old[1]) / 2,
      );
    }
  };
  a.onpointerup = (e) => {
    if (!points.delete(e.pointerId)) return;
    if (tap && dist([e.offsetX, e.offsetY], tap) < 6) change(...tap);
    tap = null;
  };
  a.onlostpointercapture = a.onpointercancel = (e) => {
    if (!points.has(e.pointerId)) return;
    points.delete(e.pointerId);
    tap = null;
  };
  function modes() {
    special?.show(mode === "Special");
    $("modes").replaceChildren();
    for (let name of practice || p.overlay
      ? ["Mark", "Undo"]
      : ["Mark", "Undo", "Run", "Fix", "Special"]) {
      let b = document.createElement("button");
      b.textContent = name;
      b.classList.toggle("on", mode === name);
      if (name !== "Undo") b.setAttribute("aria-pressed",String(mode === name));
      $("modes").append(b);
      b.onclick = () => {
        if (name === "Undo") {
          special?.clear();
          const entry = history.pop();
          if (typeof entry === "function") entry();
          else
            for (let [k, id, d, flag, date] of entry || []) {
              if (flag) p.review[k] = flag;
              if (date) p.dates[k] = date;
              else delete p.dates[k];
              if (id) p.cells[k] = id;
              else delete p.cells[k];
              if (d) p.done[k] = true;
              else delete p.done[k];
            }
          update();
        } else {
          const refocus = document.activeElement === b;
          mode = name;
          modes();
          if (refocus) $("modes").querySelector(".on")?.focus({preventScroll:true});
        }
      };
    }
    $("hint").textContent =
      mode === "Special"
        ? "Use the special stitch menu above the chart."
        : mode === "Fix"
          ? "Tap to replace with the selected thread. All clears the cell."
          : mode === "Run"
            ? "Tap to finish a horizontal run of matching stitches."
            : "Tap a square to mark or unmark it. Drag to move. Pinch to zoom.";
  }
  for (let t of p.threads)
    if (t.thumb) {
      let img = (images[t.id] = new Image());
      img.onload = paint;
      img.src = t.thumb;
    }
  if (desk) {
    areaActions(p, () => active, history, update);
    $("typeTotals").insertAdjacentHTML("beforebegin", '<label>Project notes<textarea id=notes rows=4 maxlength=4000 style="width:100%;font:inherit"></textarea></label>');
    $("notes").value = p.notes || "";
    $("notes").oninput = () => { p.notes = $("notes").value; };
    $("notes").onchange = () => {
      p.notes = $("notes").value;
      save();
    };
  }
  palette();
  modes();
  watch = new ResizeObserver(fit);
  watch.observe(a);
  fit();
  update();
}

// Keep this request local to the open project. Backgrounding releases the lock.
let lock;
async function toggleScreen(button) {
  if (lock) return lock.release().catch(() => {});
  button.disabled = true;
  try {
    const ticket = await navigator.wakeLock.request("screen");
    if (!button.isConnected || document.hidden || ticket.released) {
      await ticket.release();
      return;
    }
    lock = ticket;
    button.textContent = "Allow screen sleep";
    ticket.onrelease = () => {
      if (lock === ticket) lock = null;
      button.textContent = "Keep screen awake";
    };
  } catch {
    button.textContent = "Unavailable · try again";
  } finally {
    button.disabled = false;
  }
}

function areaActions(p, selected, history, update) {
  const dialog = $("workbox");
  dialog.insertAdjacentHTML("beforeend", `
    <button id="awake" hidden>Keep screen awake</button>
    <section id="batch"><h3>Change full stitches</h3>
    <p id="scope"></p>
    <label>Action<select id="batchAction">
    <option value="prior">Already stitched · no date</option>
    <option value="today">Finished today</option>
    <option value="clear">Mark unfinished</option>
    <option value="replace">Change thread</option>
    </select></label>
    <label id="destination" hidden>New thread<select id="toThread"></select></label>
    <p><button id="checkBatch">Review changes</button></p>
    <p id="notice" role="status"></p></section>`);
  $("awake").hidden = !navigator.wakeLock;
  $("awake").onclick = () => toggleScreen($("awake"));
  $("batch").hidden = !!p.overlay;
  $("batchAction").onchange = () => $("destination").hidden = $("batchAction").value !== "replace";
  $("work").addEventListener("click", () => {
    $("scope").textContent = "Uses the four rectangle fields above. Filter: " +
      (p.threads[selected()-1]?.name || "All threads") +
      ". Blank squares and special stitches stay unchanged.";
    $("notice").textContent = "";
    $("toThread").replaceChildren(...p.threads.filter(t => t.id !== selected())
      .map(t => new Option(t.name,t.id)));
  });
  $("checkBatch").onclick = () => {
    const [x,y,w,h] = ["ax","ay","aw","ah"].map(id => $(id).valueAsNumber);
    const say = text => $("notice").textContent = text;
    if (![x,y,w,h].every(n => Number.isSafeInteger(n) && n>0) ||
      x+w-1>p.cols || y+h-1>p.rows) return say("Choose a rectangle within the chart.");
    const op = $("batchAction").value, dest = +$("toThread").value, id = selected();
    if (op === "replace" && (!id || !dest))
      return say("Close and select a single thread first. You need another thread to switch to.");
    const group = [];
    for (const key in p.cells) {
      const old = p.cells[key];
      if (id && old !== id) continue;
      const [i,j] = key.split(",").map(Number);
      if (i<x-1 || i>=x+w-1 || j<y-1 || j>=y+h-1) continue;
      if (op !== "replace" && !!p.done[key] !== (op === "clear")) continue;
      group.push([key,old,p.done[key],null,p.dates[key]]);
      if (group.length > 50000) return say("Choose a smaller rectangle, up to 50,000 changes.");
    }
    if (!group.length) return say("No matching stitches need this change.");
    const action = op === "replace" ? "Switch to " + p.threads[dest-1].name : $("batchAction").selectedOptions[0].text;
    if (!confirm(action + " for " + group.length + " full stitches?\n" +
      (p.threads[id-1]?.name || "All threads") + " · rows " + y + "–" + (y+h-1) +
      " · columns " + x + "–" + (x+w-1) + "\nUse Undo immediately to reverse this change.")) return;
    const today = day();
    for (const [key] of group) {
      if (op === "replace") p.cells[key] = dest;
      else {
        if (op === "clear") delete p.done[key];
        else p.done[key] = true;
        if (op === "today") p.dates[key] = today;
        else delete p.dates[key];
      }
    }
    history.push(group);
    // Bound retained cell snapshots on tablets with limited memory.
    let snapshots = 0;
    for (let i = history.length-1; i >= 0; i--) {
      if (Array.isArray(history[i])) snapshots += history[i].length;
      if (snapshots > 100000 || history.length-i > 200) {
        history.splice(0,i+1);
        break;
      }
    }
    dialog.close();
    update();
    $("hint").textContent = group.length + " changed. Tap Undo to reverse.";
  };
}
