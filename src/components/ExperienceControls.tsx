"use client";
import { useEffect, useState } from "react";
import { Heart, RotateCcw, Star } from "lucide-react";
import type { CartDTO, OrderDTO } from "./ui-utils";

export type CheckoutOptions = { deliveryAddress?: string; scheduledFor?: string; paymentMethod?: "CASH" | "UPI_DEMO" | "CARD_DEMO"; promoCode?: string };
type Address = {id:string;label:string;address:string};
type Experience = {addresses:Address[];deliveries:number;points:number};
const field = "w-full rounded-xl border border-tg-outline-variant bg-tg-surface-lowest px-3 py-2 text-sm text-tg-on-surface";
const action = "rounded-full bg-tg-primary px-4 py-2 text-sm font-semibold text-tg-on-primary disabled:opacity-50";
async function request(body?: object, query = "") {
  const res = await fetch("/api/experience"+query, body ? {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)} : {cache:"no-store"});
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message ?? "Could not complete the request.");
  return data;
}

export function CheckoutControls({address, onChange}: {address:string;onChange:(o:CheckoutOptions)=>void}) {
  const [data,setData] = useState<Experience | null>(null);
  const [options,setOptions] = useState<CheckoutOptions>({deliveryAddress:address,paymentMethod:"CASH"});
  const [schedule,setSchedule] = useState(false);
  const [label,setLabel] = useState("Home");
  const [error,setError] = useState("");
  useEffect(()=>{ void request().then(setData).catch(e=>setError(e.message)); },[]);
  const change = (patch:CheckoutOptions) => { const next={...options,...patch}; setOptions(next); onChange(next); };
  const save = async () => {
    try { setData(await request({action:"saveAddress",label,address:options.deliveryAddress})); setError(""); }
    catch(e) { setError((e as Error).message); }
  };
  return <section className="experience-card">
    <h2>Checkout preferences</h2>
    <label>Delivery address
      <input className={field} value={options.deliveryAddress ?? ""} maxLength={300} onChange={e=>change({deliveryAddress:e.target.value})}/>
    </label>
    {data?.addresses.length ? <div className="flex flex-wrap gap-2">{data.addresses.map(a=><span key={a.id} className="inline-flex items-center gap-1 rounded-full border border-tg-outline-variant px-2 py-1 text-xs">
      <button onClick={()=>change({deliveryAddress:a.address})}>{a.label}</button>
      <button aria-label={`Remove ${a.label}`} onClick={()=>void request({action:"removeAddress",id:a.id}).then(setData).catch(e=>setError(e.message))}>×</button>
    </span>)}</div> : null}
    <div className="flex gap-2"><input aria-label="Address label" className={field} value={label} maxLength={40} onChange={e=>setLabel(e.target.value)}/>
      <button className={action} onClick={()=>void save()}>Save address</button></div>
    <label>Payment method
      <select className={field} value={options.paymentMethod} onChange={e=>change({paymentMethod:e.target.value as CheckoutOptions["paymentMethod"]})}>
        <option value="CASH">Cash on delivery</option><option value="UPI_DEMO">UPI · demo</option><option value="CARD_DEMO">Card · demo</option>
      </select>
    </label>
    <small>Digital payments are simulated. No money is charged. Delivery estimates use your profile location.</small>
    <label className="flex items-center gap-2"><input type="checkbox" checked={schedule} onChange={e=>{setSchedule(e.target.checked);change({scheduledFor:e.target.checked ? "" : undefined});}}/> Schedule delivery</label>
    {schedule && <label>Desired delivery time
      <input type="datetime-local" className={field} onChange={e=>change({scheduledFor:e.target.value ? new Date(e.target.value).toISOString() : ""})}/>
      <small>Choose a time within 7 days, allowing for the estimated delivery time plus 5 minutes.</small>
    </label>}
    <label>Offer code
      <input className={field} placeholder="GENIE5" value={options.promoCode ?? ""} maxLength={30} onChange={e=>change({promoCode:e.target.value.toUpperCase()})}/>
    </label>
    <div className="rounded-xl bg-tg-surface-low p-3 text-xs text-tg-on-surface-variant">
      <strong>Rewards · {data?.points ?? 0} points</strong><br/>GENIE5 gives 5% off. After 3 deliveries, THANKYOU gives 10% off. Both require ₹299 subtotal and cap savings at ₹50.
    </div>
    {error && <p role="alert">{error}</p>}
  </section>;
}

export function DishAdd({id,name,category,disabled,onAdd}: {id:string;name:string;category:string;disabled:boolean;onAdd:(id:string,notes?:string)=>Promise<void>}) {
  const [open,setOpen]=useState(false); const [spice,setSpice]=useState(""); const [portion,setPortion]=useState(""); const [extras,setExtras]=useState(""); const [note,setNote]=useState(""); const [adding,setAdding]=useState(false);
  const food=`${name} ${category}`.toLowerCase();
  const spicy=/curry|biryani|noodle|manchurian|kebab|chilli|spicy|masala|sambar|rasam/.test(food);
  const portionable=/pizza|pasta|bowl|biryani|thali|platter|meal|burger|sandwich|dosa|rice/.test(food);
  const drink=/chai|tea|coffee|juice|shake|lassi|drink|beverage/.test(food);
  const hasRequests=Boolean((spicy&&spice)||(portionable&&portion)||extras.trim()||note.trim());
  const add=async()=>{setAdding(true);try{await onAdd(id,[spicy&&spice&&`Spice: ${spice}`,portionable&&portion&&`Portion: ${portion}`,extras.trim()&&`Extras: ${extras.trim()}`,note.trim()].filter(Boolean).join("; ").slice(0,250)||undefined);setOpen(false);}finally{setAdding(false);}};
  return <div className="flex w-full flex-col items-stretch gap-2 sm:items-end">
    <button type="button" aria-expanded={open} className={action} disabled={disabled} onClick={()=>setOpen(!open)}>{open?"Done customizing":"Customize your plate"}</button>
    {open&&<section aria-label={`Customize ${name}`} className="w-full rounded-2xl border border-tg-outline-variant bg-tg-surface-low p-4 text-left shadow-sm sm:min-w-72">
      <div className="mb-3"><p className="font-serif text-base font-semibold text-tg-on-surface">Make it yours</p><p className="mt-1 text-xs font-semibold text-tg-primary">For {name}</p><p className="text-xs text-tg-on-surface-variant">Choose the little details that suit this dish.</p></div>
      {(spicy||portionable)&&<div className="grid gap-3 sm:grid-cols-2">
        {spicy&&<label className="text-xs font-medium text-tg-on-surface">🌶️ Spice level<select className={`${field} mt-1 cursor-pointer bg-tg-surface-lowest px-3 py-3 font-medium shadow-sm transition hover:border-tg-primary focus:border-tg-primary focus:outline-none focus:ring-2 focus:ring-tg-primary/20`} value={spice} onChange={e=>setSpice(e.target.value)}><option value="">Kitchen choice</option><option value="Mild">Gentle</option><option value="Medium">Balanced</option><option value="Hot">Extra kick</option></select></label>}
        {portionable&&<label className="text-xs font-medium text-tg-on-surface">🍛 Portion size<select className={`${field} mt-1 cursor-pointer bg-tg-surface-lowest px-3 py-3 font-medium shadow-sm transition hover:border-tg-primary focus:border-tg-primary focus:outline-none focus:ring-2 focus:ring-tg-primary/20`} value={portion} onChange={e=>setPortion(e.target.value)}><option value="">Regular</option><option value="Small">Light portion</option><option value="Large">Extra hearty</option></select></label>}
      </div>}
      {/pizza|pasta|dosa|idli|paratha|fries|noodle|rice|bowl|drink|chai|tea|coffee|juice|shake|lassi/.test(food)&&<label className="mt-3 block text-xs font-medium text-tg-on-surface">✨ {drink?"Add a syrup or side":"Add-ons or sides"}<input className={`${field} mt-1`} maxLength={50} placeholder={drink?"Extra shot, oat milk, less ice":"Extra chutney, dip, or garnish"} value={extras} onChange={e=>setExtras(e.target.value)}/></label>}
      <label className="mt-3 block text-xs font-medium text-tg-on-surface">💬 {drink?"Sweetness or kitchen note":"Note for the kitchen"}<textarea className={`${field} mt-1 min-h-20 resize-y`} maxLength={180} placeholder="Anything helpful for the chef?" value={note} onChange={e=>setNote(e.target.value)}/></label>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><small className="text-tg-on-surface-variant">Requests depend on kitchen availability.</small><button className={action} disabled={disabled||adding} onClick={()=>void add()}>{adding?"Adding…":hasRequests?"Add with requests":"Add to cart"}</button></div>
    </section>}
  </div>;
}
export function CartNote({id,notes,onUpdated}: {id:string;notes?:string|null;onUpdated:(cart:CartDTO)=>void}) {
  const [value,setValue]=useState(notes ?? "");
  const [error,setError]=useState("");
  return <details className="mt-1 text-xs"><summary className="cursor-pointer text-tg-primary">{notes ? "Edit request" : "Add preparation request"}</summary>
    <div className="mt-2 flex gap-2"><input className={field} maxLength={250} value={value} onChange={e=>setValue(e.target.value)}/>
    <button className={action} onClick={()=>void request({action:"note",id,notes:value}).then(d=>{onUpdated(d);setError("");}).catch(e=>setError(e.message))}>Save</button></div>
    {error && <p role="alert">{error}</p>}
  </details>;
}

export function OrderExtras({order,onUpdated}: {order:OrderDTO;onUpdated:(o:OrderDTO)=>void}) {
  const [rating,setRating]=useState(order.restaurantRating ?? 0);
  const [review,setReview]=useState(order.restaurantReview ?? "");
  const [editing,setEditing]=useState(!order.restaurantRating);
  const [replace,setReplace]=useState(false);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const reorder=async (confirmed:boolean)=>{
    setBusy(true);setError("");
    try { await request({action:"reorder",id:order.id,replace:confirmed}); window.location.href="/?tab=cart"; }
    catch(e) { const message=(e as Error).message; if(message.includes("Confirm replacement")) setReplace(true); else setError(message); }
    finally {setBusy(false);}
  };
  const save=async()=>{
    setBusy(true);setError("");
    try { const updated=await request({action:"review",id:order.id,rating,review});onUpdated(updated);setEditing(false); }
    catch(e) {setError((e as Error).message);} finally {setBusy(false);}
  };
  return <section className="experience-card">
    <button className={action} disabled={busy} onClick={()=>void reorder(false)}><RotateCcw size={15} className="inline mr-2"/>Reorder meal</button>
    {replace && <div><p>Your cart already has items. Replace it with this meal?</p><button className={action} onClick={()=>void reorder(true)}>Replace cart</button> <button onClick={()=>setReplace(false)}>Cancel</button></div>}
    <h2><Heart size={16} className="inline mr-2"/>Restaurant review</h2>
    {editing ? <>
      <div className="flex gap-1" role="group" aria-label="Restaurant rating">{[1,2,3,4,5].map(n=><button key={n} aria-label={`${n} stars`} aria-pressed={rating===n} onClick={()=>setRating(n)}><Star size={23} fill={n<=rating?"#e9a83a":"none"} color="#b78025"/></button>)}</div>
      <textarea className={field} value={review} maxLength={500} placeholder="Optional review of the food and restaurant" onChange={e=>setReview(e.target.value)}/>
      <button className={action} disabled={!rating || busy} onClick={()=>void save()}>Save restaurant review</button>
    </> : <><p>{rating} / 5 stars · {review}</p><button onClick={()=>setEditing(true)}>Edit review</button></>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

export function RestaurantReviews({id}: {id:string}) {
  const [data,setData]=useState<{reviews:Array<{restaurantRating:number;restaurantReview:string|null;reviewedAt:Date|string|null}>;averageRating:number|null;count:number}|null>(null);
  useEffect(()=>{let live=true;void request(undefined,`?restaurantId=${encodeURIComponent(id)}`).then((d)=>{if(live)setData(d);}).catch(()=>{});return()=>{live=false;};},[id]);
  if(!data)return null;
  return <section aria-label="Restaurant reviews" className="my-3 rounded-2xl border border-tg-outline-variant bg-tg-surface-lowest p-4 text-sm shadow-sm">
    <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-2"><div className="flex items-baseline gap-2"><h3 className="font-serif text-base font-semibold text-tg-on-surface">Guest notes</h3><span className="font-semibold text-tg-primary">{data.count?`${data.averageRating?.toFixed(1)} ★`:"New kitchen"}</span></div><span className="text-xs leading-relaxed text-tg-on-surface-variant">{data.count?`${data.count} verified ${data.count===1?"review":"reviews"}`:"Be the first to review after delivery"}</span></div>
    {data.reviews.length>0&&<div className="mt-3 grid gap-2 sm:grid-cols-2">{data.reviews.slice(0,4).map((r,i)=><article key={`${r.reviewedAt}-${i}`} className="rounded-xl bg-tg-surface-low p-3"><div className="font-semibold text-tg-primary">{"★".repeat(r.restaurantRating)}<span className="text-tg-outline">{"★".repeat(5-r.restaurantRating)}</span></div>{r.restaurantReview&&<p className="mt-1 text-xs leading-relaxed text-tg-on-surface-variant">“{r.restaurantReview}”</p>}</article>)}</div>}
  </section>;
}