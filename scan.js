export async function raster(file, add) {
  if (/pdf$/i.test(file.name)) {
    const pdf = await import("./pdf.min.mjs");
    pdf.GlobalWorkerOptions.workerSrc = new URL(
      "pdf.worker.min.mjs",
      import.meta.url,
    ).href;
    const doc = await pdf.getDocument({
      data: await file.arrayBuffer(),
      isEvalSupported: false,
    }).promise;
    try {
      for (let n = 1; n <= doc.numPages; n++) {
        let page = await doc.getPage(n),
          v = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: 2600 / Math.max(v.width, v.height),
        });
        let c = canvas(viewport.width, viewport.height);
        await page.render({ canvasContext: c, viewport }).promise;
        await add(c, await legend(page,n).catch(() => []));
        page.cleanup();
      }
    } finally {
      await doc.destroy();
    }
  } else {
    const img = await createImageBitmap(file),
      s = Math.min(1, 3000 / Math.max(img.width, img.height)),
      c = canvas(img.width * s, img.height * s);
    c.drawImage(img, 0, 0, c.canvas.width, c.canvas.height);
    img.close();
    await add(c);
  }
}
function canvas(w, h) {
  let a = document.createElement("canvas");
  a.width = w;
  a.height = h;
  let c = a.getContext("2d", { willReadFrequently: true });
  c.fillStyle = "white";
  c.fillRect(0, 0, w, h);
  return c;
}
export function detect(c, info = {}) {
  const { width: w, height: h } = c.canvas,
    data = c.getImageData(0, 0, w, h).data,
    xs = new Uint32Array(w),
    ys = new Uint32Array(h);
  for (let i = 0; i < w * h; i++)
    if (data[4 * i] + data[4 * i + 1] + data[4 * i + 2] < 720) {
      xs[i % w]++;
      ys[Math.floor(i / w)]++;
    }
  function axis(a) {
    let peaks = [],
      limit = Math.max(...a) * 0.64;
    for (let i = 0; i < a.length; i++)
      if (a[i] > limit) {
        let start = i;
        while (a[i + 1] > limit) i++;
        peaks.push(Math.round((start + i) / 2));
      }
    let best = [0, a.length, 20],
      score = 0;
    for (let i = 0; i < peaks.length - 2; i++) {
      let step = peaks[i + 1] - peaks[i];
      if (step < 5) continue;
      let j = i + 1;
      while (
        j + 1 < peaks.length &&
        Math.abs(peaks[j + 1] - peaks[j] - step) <= Math.max(2, 0.12 * step)
      )
        j++;
      if (j - i > score && j - i >= 2) {
        best = [peaks[i], peaks[j], j - i];
        score = j - i;
      }
    }
    if (score && best[1]-best[0] >= a.length*0.12 && limit >= (a===xs?h:w)*0.075) info.axes = (info.axes || 0) + 1;
    return best;
  }
  let [left, right, cols] = axis(xs),
    [top, bottom, rows] = axis(ys);
  return { left, right, top, bottom, cols, rows, x: 0, y: 0 };
}
export function read(c, g, threads, cells, review) {
  let { width: w, height: h } = c.canvas,
    data = c.getImageData(0, 0, w, h).data;
  let dx = (g.right - g.left) / g.cols,
    dy = (g.bottom - g.top) / g.rows;
  const samples = new Uint16Array(48 * 48);
  for (let y = 0; y < g.rows; y++)
    for (let x = 0; x < g.cols; x++) {
      let vec = Array(144).fill(0),
        sum = [0, 0, 0],
        count = 0,
        ink = 0,
        sx = 0,
        sy = 0;
      for (let j = 0; j < 48; j++)
        for (let i = 0; i < 48; i++) {
          let p =
            4 *
            (Math.floor(g.top + (y + 0.14 + (0.72 * (j + 0.5)) / 48) * dy) * w +
              Math.floor(g.left + (x + 0.14 + (0.72 * (i + 0.5)) / 48) * dx));
          let a = 255 - Math.min(data[p], data[p + 1], data[p + 2]);
          if (a > 48) {
            samples[count] = j * 48 + i;
            sx += i;
            sy += j;
            count++;
            ink += a;
            for (let k = 0; k < 3; k++) sum[k] += data[p + k];
          }
        }
      if (count < 52 || ink < 7600) continue;
      // Correct small registration shifts without centering intentionally offset marks.
      const shift = (n) =>
        Math.max(-2, Math.min(2, Math.round(23.5 - n / count)));
      const ox = shift(sx),
        oy = shift(sy);
      for (let n = 0; n < count; n++) {
        const i = (samples[n] % 48) + ox,
          j = Math.floor(samples[n] / 48) + oy;
        if (i >= 0 && j >= 0 && i < 48 && j < 48)
          vec[Math.floor(j / 4) * 12 + Math.floor(i / 4)] += 1 / 16;
      }
      let rgb = sum.map((a) => Math.round(a / count)),
        best = 0.14,
        t;
      for (let item of threads) {
        let diff = 0;
        for (let k = 0; k < 144; k++) diff += (item.vec[k] - vec[k]) ** 2;
        diff /= Math.max(count, item.count) / 16;
        diff += rgb.reduce((s, v, i) => s + ((v - item.rgb[i]) / 160) ** 2, 0);
        if (diff < best) {
          best = diff;
          t = item;
        }
      }
      const key = x + g.x + "," + (y + g.y);
      const weak = t && best > 0.098;
      function thumbnail() {
        const clip = canvas(44, 44);
        clip.drawImage(
          c.canvas,
          g.left + (x + 0.1) * dx,
          g.top + (y + 0.1) * dy,
          0.8 * dx,
          0.8 * dy,
          0,
          0,
          44,
          44,
        );
        return clip.canvas.toDataURL();
      }
      if (!t) {
        if (threads.length >= 512)
          throw Error(
            "Too many symbol groups. Check the crop or try a cleaner image.",
          );
        let thumb = canvas(44, 44);
        thumb.drawImage(
          c.canvas,
          g.left + (x + 0.1) * dx,
          g.top + (y + 0.1) * dy,
          0.8 * dx,
          0.8 * dy,
          0,
          0,
          44,
          44,
        );
        t = {
          id: threads.length + 1,
          name: "Thread " + (threads.length + 1),
          vec,
          count,
          rgb,
          color: "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join(""),
          thumb: thumb.canvas.toDataURL(),
        };
        threads.push(t);
      }
      const conflict = cells[key] && cells[key] !== t.id;
      if (conflict || weak) {
        const reason = conflict
          ? "Pages disagree. Earlier page used thread " + cells[key]
          : "Weak symbol match";
        review[key] = { reason };
        if (Object.keys(review).length <= 64) review[key].thumb = thumbnail();
      }
      cells[key] = t.id;
    }
}

// Only read explicit brand + code pairs. Preserve leading zeros and page provenance.
export async function legend(page, n) {
  const rows = new Map(), found = [];
  const {items} = await page.getTextContent();
  if (items.length > 30000) return [];
  for (const item of items) {
    if (!item.str?.trim() || item.transform[1] || item.transform[2]) continue;
    const y = Math.round(item.transform[5] / 2);
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y).push(item);
  }
  for (const row of rows.values()) {
    let line = "", end = -Infinity;
    for (const item of row.sort((a,b) => a.transform[4]-b.transform[4])) {
      const x = item.transform[4];
      line += (x-end > 48 ? "|" : x-end > 0.6 ? " " : "") + item.str;
      end = x + item.width;
    }
    for (const field of line.split("|")) {
      const matches = [...field.matchAll(/\b(DMC|Anchor)[ \t:#-]+(B5200|Blanc|Ecru|[0-9]{1,4})\b(?![ \t]*[.,/+-][0-9])/gi)];
      for (const m of matches) {
        if (/^0+$/.test(m[2]) || /^(?:strand|count|stitch|skein|cm|mm)/i.test(field.slice(m.index+m[0].length).trim())) continue;
        const prefix = field.slice(0,m.index).trim();
        const symbol = matches.length === 1 && /^\S$/u.test(prefix) ? prefix : "";
        const code = (/dmc/i.test(m[1]) ? "DMC " : "Anchor ") + m[2];
        found.push({code, symbol, page:n});
        if (found.length === 256) return found;
      }
    }
  }
  return found;
}

// Compare complete strips, including blank positions. Reject repeats, weak
// evidence and multiple possible joins. Never infer placement from pitch alone.
export function seam(a,b) {
  if (!a.pattern || !b.pattern || a.edited || b.edited) return null;
  const matches = [];
  for (const across of [true,false]) {
    const [along,cross] = across ? ["cols","rows"] : ["rows","cols"];
    const length = a.grid[cross];
    if (length !== b.grid[cross]) continue;
    const at = (p,i,j) => p.pattern[across ? i+","+j : j+","+i] || 0;
    for (let n=1; n<=Math.min(12,a.grid[along]-1,b.grid[along]-1); n++) {
      let same = true, ink = 0;
      const ids = new Set(), strips = new Set();
      for (let i=0; same && i<n; i++) {
        const strip = [];
        for (let j=0;j<length;j++) {
          const id = at(b,i,j);
          if (at(a,a.grid[along]-n+i,j)!==id) { same=false; break; }
          if (id) { ink++; ids.add(id); }
          strip.push(id);
        }
        strips.add(strip.join(","));
      }
      if (same && ink>=6 && ids.size>=3 && strips.size>=Math.min(2,n))
        matches.push({across,n});
    }
  }
  return matches.length===1 ? matches[0] : null;
}
