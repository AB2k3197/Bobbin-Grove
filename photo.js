import {shades,chip} from "./dmc.js";

// Work on a histogram so the expensive nearest-shade search runs at most
// 32,768 times, regardless of the number of squares in the design.
const palette=shades.map(s=>({...s,rgb:[1,3,5].map(i=>parseInt(s.color.slice(i,i+2),16))}));
const white=palette.find(s=>s.code==="B5200");
const distance=([r,g,b],[x,y,z])=>2*(r-x)**2+4*(g-y)**2+3*(b-z)**2;

function quantize(image,cols,rows,limit,blank,lock) {
  const c=document.createElement("canvas");
  c.width=cols;c.height=rows;
  const ctx=c.getContext("2d");
  // Sample the center of each stitch. Interpolation would invent extra
  // colors along boundaries in flat-color drawings.
  ctx.imageSmoothingEnabled=false;
  const scale=Math.max(cols/image.width,rows/image.height);
  const w=lock?cols:image.width*scale,h=lock?rows:image.height*scale;
  ctx.drawImage(image,(cols-w)/2,(rows-h)/2,w,h);
  const pixels=ctx.getImageData(0,0,cols,rows).data;
  const bins=new Map(),keys=new Uint16Array(cols*rows);
  for(let i=0;i<keys.length;i++){
    const j=i*4,a=pixels[j+3]/255;
    if(!a)continue;
    const r=Math.round(255+(pixels[j]-255)*a),
      g=Math.round(255+(pixels[j+1]-255)*a),
      b=Math.round(255+(pixels[j+2]-255)*a);
    const pure=r+g+b===765;
    if(blank&&pure)continue;
    const key=pure?32769:1+((r>>3)*1024+(g>>3)*32+(b>>3));
    keys[i]=key;
    if(!bins.has(key))bins.set(key,{n:0,r:0,g:0,b:0});
    const bin=bins.get(key);
    bin.n++;bin.r+=r;bin.g+=g;bin.b+=b;
  }
  if(!bins.size)throw Error("All squares are blank. Keep white floss or choose another photo.");
  const weights=new Map();
  for(const [key,bin] of bins){
    bin.rgb=[bin.r/bin.n,bin.g/bin.n,bin.b/bin.n];
    let best=Infinity;
    for(const s of palette){
      const d=distance(s.rgb,bin.rgb);
      if(d<best){best=d;bin.shade=s;}
    }
    if(key===32769)bin.shade=white;
    weights.set(bin.shade,(weights.get(bin.shade)||0)+bin.n);
  }
  // Keep true white, then favor shades covering many poorly represented cells.
  const selected=[],errors=new Map();
  while(selected.length<Math.min(limit,weights.size)){
    let score=-1,next;
    for(const [s,n] of weights){
      const d=selected.length?Math.min(errors.get(s)??Infinity,distance(s.rgb,selected.at(-1).rgb)):1;
      errors.set(s,d);
      if(n*d>score){score=n*d;next=s;}
    }
    selected.push(!selected.length&&bins.has(32769)?white:next);
  }
  const used=new Map();
  for(const [key,bin] of bins){
    let best=Infinity;
    for(const s of selected){
      const d=distance(s.rgb,bin.rgb);
      if(d<best){best=d;bin.shade=s;}
    }
    if(key===32769)bin.shade=white;
    if(!used.has(bin.shade))used.set(bin.shade,{id:used.size+1,count:0});
    bin.entry=used.get(bin.shade);
    bin.entry.count+=bin.n;
  }
  const threads=Array.from(used,([{name,color,symbol},{id}])=>({id,name,color,symbol}));
  const cells={};
  ctx.clearRect(0,0,cols,rows);
  for(let i=0;i<keys.length;i++)if(keys[i]){
    const bin=bins.get(keys[i]),x=i%cols,y=Math.floor(i/cols);
    cells[x+","+y]=bin.entry.id;
    ctx.fillStyle=bin.shade.color;ctx.fillRect(x,y,1,1);
  }
  return {chart:{cols,rows,cells,threads,dmc:true},used,c};
}

export function photo(view,fresh,editor){
  view.innerHTML=`<section id="photo"><small>PHOTO TO PATTERN</small><h2>Create pattern from photo</h2>
  <p>Choose a photo or drawing. Everything stays on this device. For a printed grid, use Import chart instead.</p>
  <label>Photo · PNG, JPEG or WebP<input id="picture" type="file" accept="image/png,image/jpeg,image/webp"></label>
  <div id="settings" hidden>
  <label>Project name<input id="photoName" maxlength="80"></label>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
  <label>Width · stitches<input type="number" inputmode="numeric" id="across" min="1" max="10000"></label>
  <label>Height · stitches<input type="number" inputmode="numeric" id="down" min="1" max="10000"></label></div>
  <label class="switch"><input type="checkbox" checked id="ratio">Keep photo proportions</label>
  <small>Turn off to set both sizes. The photo will be cropped around its center to fit.</small>
  <label>Maximum DMC colors · 2 to 489<input id="colors" type="number" inputmode="numeric" value="16" min="2" max="489"></label>
  <label class="switch"><input type="checkbox" id="blank">Leave pure white unstitched</label>
  <small>White normally uses B5200. Transparent pixels are always blank. Light shades may still use white floss.</small>
  <p id="sizeHelp"></p><button id="generate" class="primary">Preview pattern</button></div>
  <p role="status" id="photoStatus"></p>
  <section id="result" hidden><h2>Pattern preview</h2><div id="art"></div>
  <p id="photoCount"></p><div class="row"><button id="make" class="primary">Create project</button><button id="saveArt">Save preview PNG</button></div>
  <p>Tap the picture to inspect its stitches. Checkered squares are blank.</p>
  <canvas id="detailView" aria-label="Magnified stitch symbols"></canvas><small id="positionPhoto"></small>
  <p> Export chart saves the editable pattern and thread key. Screen colors are approximate.</p>
  <h3>Thread key · stitch counts</h3><div id="photoKey"></div></section></section>`;
  window.scrollTo(0,0);
  const el=id=>view.querySelector("#"+id);
  const file=el("picture"),x=el("across"),y=el("down"),lock=el("ratio"),colors=el("colors"),
    result=el("result"),status=el("photoStatus"),go=el("generate"),name=el("photoName");
  let source,version=0;
  function update(event){
    result.hidden=true;status.textContent="";
    if(lock.checked&&event?.target!==colors){
      if(event?.target===y)x.value=Math.max(1,Math.round(+y.value*source.width/source.height));
      else y.value=Math.max(1,Math.round(+x.value*source.height/source.width));
    }
    const n=x.value*y.value;
    go.disabled=![x,y,colors].every(i=>i.value&&i.validity.valid)||n>250000;
    el("sizeHelp").textContent=go.disabled?"Use whole numbers, 1–10,000 stitches per side and up to 250,000 squares in total to control memory during edits and backups. Choose 2–489 colors.":
      n.toLocaleString()+" squares. "+(n>50000?"Large designs can be slow or run out of memory on phones. Try a smaller preview first. ":"")+
      (x.value>source.width||y.value>source.height?"Enlarging repeats pixels and adds no detail.":"");
  }
  file.onchange=async()=>{
    const f=file.files[0],v=++version;
    file.value="";
    if(!f)return;
    source?.close();source=null;
    result.hidden=el("settings").hidden=true;
    status.textContent="Opening photo…";
    try{
      const img=await createImageBitmap(f);
      if(v!==version||!file.isConnected){img.close();return;}
      source=img;
      name.value=f.name.replace(/\.[^.]+$/,"").slice(0,80);
      lock.checked=true;
      x.value=Math.max(1,Math.round(120*img.width/Math.max(img.width,img.height)));
      el("settings").hidden=false;update();
    }catch{status.textContent="Could not open that photo. Try a smaller PNG or JPEG.";}
  };
  for(const field of [x,y,colors,lock,el("blank")])field.oninput=update;
  go.onclick=()=>{
    try{
      const {chart,used,c}=quantize(source,+x.value,+y.value,+colors.value,el("blank").checked,lock.checked);
      const key=el("photoKey");key.replaceChildren();
      let count=0;
      for(const [s,item] of used){
        const row=document.createElement("p");
        row.append(chip(s)," "+s.name+" · "+s.label+" · "+item.count);
        key.append(row);count+=item.count;
      }
      el("art").replaceChildren(c);
      c.style.width=Math.min(600,chart.cols/chart.rows*window.innerHeight*.44)+"px";
      c.setAttribute("aria-label","Pattern overview");
      const detail=el("detailView"),ctx=detail.getContext("2d");
      const cols=Math.min(chart.cols,9),rows=Math.min(chart.rows,7);
      detail.width=cols*48;detail.height=rows*48;
      const ink=chart.threads.map(t=>chip(t).style.color);
      function inspect(cx,cy){
        const left=Math.min(chart.cols-cols,Math.max(0,Math.floor(cx-cols/2)));
        const top=Math.min(chart.rows-rows,Math.max(0,Math.floor(cy-rows/2)));
        el("positionPhoto").textContent="Columns "+(left+1)+"–"+(left+cols)+" · Rows "+(top+1)+"–"+(top+rows);
        ctx.clearRect(0,0,detail.width,detail.height);
        ctx.font="bold 26px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";
        ctx.strokeStyle="#44645766";
        for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
          const t=chart.threads[chart.cells[(left+i)+","+(top+j)]-1];
          if(t){
            ctx.fillStyle=t.color;ctx.fillRect(i*48,j*48,48,48);
            ctx.fillStyle=ink[t.id-1];ctx.fillText(t.symbol,i*48+24,j*48+24,42);
          }
          ctx.strokeRect(i*48+.5,j*48+.5,47,47);
        }
      }
      inspect(chart.cols/2,chart.rows/2);
      c.onclick=e=>inspect(e.offsetX/c.clientWidth*chart.cols,e.offsetY/c.clientHeight*chart.rows);
      el("photoCount").textContent=chart.cols+" × "+chart.rows+" · "+count+" stitches · "+(chart.cols*chart.rows-count)+" blank · "+used.size+" colors";
      el("make").onclick=()=>{source.close();editor(Object.assign(fresh(name.value.trim()||"Photo pattern"),chart));};
      el("saveArt").onclick=()=>{
        const link=document.createElement("a");
        link.download="bobbin-preview.png";link.href=c.toDataURL();link.click();
      };
      result.hidden=false;status.textContent="";
      result.scrollIntoView({block:"start"});
    }catch(e){result.hidden=true;status.textContent=e.message.startsWith("All squares")?e.message:"Try a smaller design to reduce memory use.";}
  };
}
