import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuthenticatedUser, safeJsonParseStringArray } from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";
import { checkItemConstraints } from "@/lib/commerce/constraints";
import { formatInr } from "@/lib/money";
export const dynamic = "force-dynamic";
const query = z.object({budget:z.coerce.number().int().min(50).max(5000),mood:z.enum(["comfort","light","spicy","any"])});
export async function GET(request: Request) {
  try {
    const user=await requireAuthenticatedUser(request);
    const params=new URL(request.url).searchParams;
    const {budget,mood}=query.parse({budget:params.get("budget") ?? 300,mood:params.get("mood") ?? "any"});
    const items=await prisma.menuItem.findMany({where:{isAvailable:true,pricePaise:{lte:budget*100},restaurant:{isOpen:true}},include:{restaurant:{select:{name:true,id:true}}}});
    const words:Record<string,RegExp>={comfort:/biryani|dosa|bowl|thali|rice|pasta|curry/i,light:/salad|soup|idli|fruit|fresh|grill/i,spicy:/spicy|masala|chilli|pepper|biryani/i,any:/$^/};
    const allowed=items.filter(m=>checkItemConstraints({name:m.name,isVeg:m.isVeg,isVegan:m.isVegan,isJainFriendly:m.isJainFriendly,isEggetarian:m.isEggetarian,allergens:safeJsonParseStringArray(m.allergensJson)},{dietaryPreference:user.dietaryPreference,allergens:user.allergens}).allowed);
    const score=(m:typeof items[number])=>(words[mood].test(m.name+" "+m.category)?4:0)+(m.isPopular?2:0)+(/main|meal|rice|dosa|thali|bowl/i.test(m.category+" "+m.name)?3:0)+(mood==="spicy" && m.spiceLevel==="hot"?3:0)+(mood==="light" && m.spiceLevel==="mild"?1:0);
    allowed.sort((a,b)=>score(b)-score(a)||a.pricePaise-b.pricePaise||a.name.localeCompare(b.name));
    const seen=new Set<string>();
    const picks=allowed.filter(m=>{if(seen.has(m.restaurantId))return false;seen.add(m.restaurantId);return true;}).slice(0,6);
    return NextResponse.json({items:picks.map(m=>({id:m.id,name:m.name,restaurant:m.restaurant.name,price:formatInr(m.pricePaise),spice:m.spiceLevel}))});
  } catch(error) {return errorToJsonResponse(error);}
}
