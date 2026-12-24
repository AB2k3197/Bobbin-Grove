import data from "./shades.js";
import {stock,saveSpareChanges} from "./supplies.js";
const el=id=>document.getElementById(id);
export const shades=data.map(([code,label,color,symbol])=>({code,label,color,symbol,name:"DMC "+code}));
const byCode=new Map(shades.map(s=>[s.code,s]));
export function shade(value) {
  let k=value.trim().toUpperCase().replace(/^DMC\s*/,"");
  if (/^\d{1,4}$/.test(k)) k=String(+k).padStart(2,"0");
  return byCode.get(k==="WHITE"?"BLANC":k);
}
function rgb(hex) {
  return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
}
function nearest(hex) {
  const [r,g,b]=rgb(hex);
  const d=s=>{
    const [x,y,z]=rgb(s.color);
    return 2*(r-x)**2+4*(g-y)**2+3*(b-z)**2;
  };
  return [...shades].sort((a,b)=>d(a)-d(b));
}
function matching(query) {
  const q=query.trim().toUpperCase();
  const list=shades.filter(s=>(s.name+" "+s.label+" "+s.color).toUpperCase().includes(q));
  const exact=shade(q);
  return exact?[exact,...list.filter(s=>s!==exact)]:list;
}
export function chip(s) {
  const box=document.createElement("span");
  box.className="shadeChip";
  box.style.background=s.color;
  box.textContent=s.symbol;
  const [r,g,b]=rgb(s.color).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
  box.style.color=.2126*r+.7152*g+.0722*b>.179?"black":"white";
  return box;
}
function paletteList(container,list,render) {
  container.replaceChildren();
  let start=0;
  function more() {
    const batch=list.slice(start,start+24);
    for(const s of batch) container.append(render(s));
    start+=batch.length;
    if(!start) container.textContent="No matching shade. Try a number or a color name.";
    if(start<list.length) {
      const button=document.createElement("button");
      button.textContent="Show more · "+(list.length-start)+" remaining";
      button.onclick=()=>{button.remove();more();};
      container.append(button);
    }
  }
  more();
}
export function parseList(text) {
  const items=new Map(), invalid=[], duplicates=[];
  for(const line of text.split(/\r?\n/)) {
    const raw=line.trim();
    if(!raw || /^code[,;\t]\s*(qty|quantity|skeins)$/i.test(raw)) continue;
    const fields=raw.split(/[,;\t]/).map(x=>x.trim());
    const s=shade(fields[0]);
    const n=fields.length===1?1:/^\d+(?:\.\d{1,3})?$/.test(fields[1])?Number(fields[1]):NaN;
    if(!s || fields.length>2 || !Number.isFinite(n) || n>100000) {
      invalid.push(raw.slice(0,64));
      continue;
    }
    if(items.has(s.name)) duplicates.push(s.code);
    items.set(s.name,n);
  }
  return {items,invalid,duplicates};
}
export function collection() {
  let saved;
  try { saved=stock(); } catch {return alert("Cannot read the shared stash. Check browser storage.");}
  const dialog=document.createElement("dialog");
  dialog.id="collection";
  dialog.innerHTML=`<div class=row><h2>My DMC threads</h2><button id=closeDmc>Close</button></div>
  <p>489 solid cotton shades. Colors are approximate. Tap a shade to toggle between one and zero. Enter a number for other amounts. Count spare skeins only, excluding thread set aside in a project. Shared stash uses these same amounts.</p>
  <details><summary>Import a list or file</summary>
  <p>One code per line. Add a comma and quantity for more than one or part of a skein. For example, 310,2 or BLANC,0.5. A code alone means one. Use 0 to clear a quantity.</p>
  <label>Text or CSV file<input id=dmcFile type=file accept=".csv,.txt,text/plain,text/csv"></label>
  <label>Paste codes<textarea id=pasted rows=5 maxlength=100000></textarea></label>
  <button id=reviewDmc>Preview changes</button><div role=status id=bulkNotice></div><div id=bulkRows></div>
  <button class=primary hidden id=commitDmc>Apply listed quantities</button></details>
  <label>Search code, name or hex<input id=searchDmc placeholder="310, green or #056517"></label>
  <button id=onlyOwned aria-pressed=false>Owned only</button>
  <p id=summaryDmc role=status></p><div id=shadeList></div>
  <p><a href=PALETTE.txt>ChartAStitch · CC BY 4.0 · coverage</a></p>`;
  el("view").append(dialog);
  el("closeDmc").onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  let owned=false;
  function invalidate() {
    el("commitDmc").hidden=true;
    el("bulkRows").textContent=el("bulkNotice").textContent="";
  }
  function commit(changes) {
    try { saved=saveSpareChanges(changes); return true; }
    catch { alert("Could not save quantities. Check device storage."); return false; }
  }
  const has=s=>saved.get(s.name)>0;
  function summary() {
    el("summaryDmc").textContent=shades.filter(has).length+" of 489 shades on hand · saved on this device";
  }
  function render() {
    summary();
    const matches=matching(el("searchDmc").value).filter(s=>!owned||has(s));
    paletteList(el("shadeList"),matches,s=>{
      const row=document.createElement("div");
      row.className="shadeRow";
      const button=document.createElement("button"), input=document.createElement("input");
      input.type="number";input.step="any";input.min=0;input.max=100000;
      input.setAttribute("aria-label",s.name+" spare skeins");
      button.append(chip(s),s.code+" · "+s.label);
      function sync(){
        input.value=saved.get(s.name)||0;
        button.setAttribute("aria-pressed",String(has(s)));
        button.classList.toggle("on",has(s));
      }
      function edit(n) {
        invalidate();
        commit([[s.name,n]]);
        sync();summary();
        if(owned && !has(s))row.remove();
      }
      button.onclick=()=>edit(has(s)?0:1);
      input.onchange=()=>{
        if(input.validity.valid && input.value!=="")edit(input.valueAsNumber);
        else {sync();alert("Use a number between 0 and 100,000.");}
      };
      sync();row.append(button,input);
      return row;
    });
  }
  el("searchDmc").oninput=render;
  el("onlyOwned").onclick=()=>{
    owned=!owned;
    el("onlyOwned").setAttribute("aria-pressed",String(owned));
    el("onlyOwned").classList.toggle("on",owned);
    render();
  };
  el("pasted").oninput=invalidate;
  el("dmcFile").onchange=async e=>{
    invalidate();
    const file=e.target.files[0];
    if(!file)return;
    e.target.value="";
    if(file.size>100000)return alert("Choose a text list under 100 KB.");
    try { const text=await file.text(); if(dialog.open){invalidate();el("pasted").value=text;} }
    catch { alert("Could not read that file. Try pasting the list."); }
  };
  el("reviewDmc").onclick=()=>{
    invalidate();
    const {items,invalid,duplicates}=parseList(el("pasted").value);
    el("bulkNotice").textContent=items.size+" listed. Other shades stay unchanged."+
      (duplicates.length?" Duplicates (last valid quantity wins): "+duplicates.slice(0,12).join(", "):"")+
      (invalid.length?" Unknown or invalid lines skipped ("+invalid.length+"): "+invalid.slice(0,10).join(" · "):"");
    el("bulkRows").innerText=[...items].map(([k,n])=>k+" · "+(saved.get(k)||0)+" → "+n).join("\n");
    el("commitDmc").hidden=!items.size;
    el("commitDmc").onclick=()=>{
      if(!commit(items))return;
      invalidate();render();
      el("bulkNotice").textContent="Saved "+items.size+" shades.";
    };
  };
  render();dialog.showModal();
}

export function picker(thread) {
  const field=el("code");
  field.closest("label").firstChild.textContent="DMC code or shade name";
  field.placeholder="Try 310 or green";
  el("symbol").closest("p").hidden=el("color").closest("p").hidden=true;
  if(!el("chooseShade")) field.closest("label").insertAdjacentHTML("afterend",
    `<section id=chooseShade><p id=choice role=status></p>
    <button id=near hidden>Suggest from image color</button>
    <button id=browse>Browse 489 shades</button>
    <button id=removeCode>Leave unmapped</button>
    <div id=matches></div></section>`);
  const list=el("matches");
  function report() {
    const s=shade(field.value);
    el("choice").replaceChildren();
    if(s)el("choice").append(chip(s),s.name+" · "+s.label+" · approximate");
    else el("choice").textContent=field.value?"Select a matching solid DMC shade.":"Unmapped · original symbol retained";
  }
  function pick(s) {
    field.value=s?.name||"";
    list.replaceChildren();
    report();
  }
  function options(shades) {
    paletteList(list,shades,s=>{
      const button=document.createElement("button");
      button.append(chip(s),s.code+" · "+s.label);
      button.onclick=()=>pick(s);
      return button;
    });
  }
  field.oninput=()=>{report();options(matching(field.value));};
  el("browse").onclick=()=>options(shades);
  el("removeCode").onclick=()=>pick(null);
  el("suggest").onchange=()=>pick(shade(el("suggest").value));
  const ink=thread?.ink;
  el("near").hidden=!ink || Math.max(...rgb(ink))-Math.min(...rgb(ink))<20;
  el("near").onclick=()=>{
    el("choice").textContent="Closest screen colors to the printed ink. Ink can differ from floss. Check your key before applying.";
    options(nearest(ink).slice(0,5));
  };
  pick(thread && shade(thread.name));
}
