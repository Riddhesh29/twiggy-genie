"use client";
import { useState } from "react";
import { Sparkles } from "lucide-react";
type Pick={id:string;name:string;restaurant:string;price:string;spice:string};
export function GeniePicks({onAdd}:{onAdd:(id:string)=>Promise<void>}) {
  const [mood,setMood]=useState("any");
  const [budget,setBudget]=useState(300);
  const [items,setItems]=useState<Pick[]|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const find=async()=>{
    setBusy(true);setError("");
    try {
      const res=await fetch(`/api/suggestions?mood=${mood}&budget=${budget}`);
      const data=await res.json();
      if(!res.ok) throw new Error(data?.error?.message ?? "Could not find suggestions.");
      setItems(data.items);
    } catch(e){setError((e as Error).message);} finally{setBusy(false);}
  };
  return <section className="experience-card">
    <h2><Sparkles size={18} className="inline mr-2"/>Genie’s dish picks</h2>
    <p className="text-sm">Explore dishes within your budget and dietary profile.</p>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label>Mood<select className="rounded-xl border p-2" value={mood} onChange={e=>setMood(e.target.value)}>
        <option value="any">Surprise me</option><option value="comfort">Comfort food</option><option value="light">Light and fresh</option><option value="spicy">Something spicy</option>
      </select></label>
      <label>Dish budget (₹)<input type="number" min={50} max={5000} className="rounded-xl border p-2" value={budget} onChange={e=>setBudget(Number(e.target.value))}/></label>
    </div>
    <button className="rounded-full bg-tg-primary px-4 py-2 font-semibold text-tg-on-primary" disabled={busy || budget<50 || budget>5000} onClick={()=>void find()}>{busy?"Finding…":"Find dishes"}</button>
    {error && <p role="alert">{error}</p>}
    {items?.length===0 && <p>No matching dishes. Try a higher budget.</p>}
    {items?.map(item=><div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-tg-surface-low p-3">
      <div><strong>{item.name}</strong><p className="text-xs">{item.restaurant} · {item.price} · {item.spice}</p></div>
      <button className="rounded-full border border-tg-primary px-3 py-1 text-sm font-semibold text-tg-primary" onClick={()=>void onAdd(item.id)}>Add</button>
    </div>)}
  </section>;
}
