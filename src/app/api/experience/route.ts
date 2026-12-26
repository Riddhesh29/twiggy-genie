import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";
import { getExperience, saveAddress, removeAddress, updateNote, reviewRestaurant, restaurantReviews, reorder } from "@/lib/commerce/experience";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const action = z.discriminatedUnion("action",[
  z.object({action:z.literal("saveAddress"),label:z.string().min(1).max(40),address:z.string().min(1).max(300)}),
  z.object({action:z.literal("removeAddress"),id:z.string().min(1)}),
  z.object({action:z.literal("note"),id:z.string().min(1),notes:z.string().max(250)}),
  z.object({action:z.literal("review"),id:z.string().min(1),rating:z.number().int().min(1).max(5),review:z.string().max(500).default("")}),
  z.object({action:z.literal("reorder"),id:z.string().min(1),replace:z.boolean().default(false)})
]);
export async function GET(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    const restaurantId = new URL(request.url).searchParams.get("restaurantId");
    return NextResponse.json(restaurantId ? await restaurantReviews(restaurantId) : await getExperience(user));
  } catch(error) { return errorToJsonResponse(error); }
}
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    const body = action.parse(await request.json());
    let result;
    switch(body.action) {
      case "saveAddress": result = await saveAddress(user,body.label,body.address); break;
      case "removeAddress": result = await removeAddress(user,body.id); break;
      case "note": result = await updateNote(user,body.id,body.notes); break;
      case "review": result = await reviewRestaurant(user,body.id,body.rating,body.review); break;
      case "reorder": result = await reorder(user,body.id,body.replace); break;
    }
    return NextResponse.json(result);
  } catch(error) { return errorToJsonResponse(error); }
}
