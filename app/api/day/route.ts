import { NextRequest } from "next/server";
import { getDay } from "@/lib/data";
import { bad, isDate } from "@/lib/db";

export async function GET(request: NextRequest) {
  const day = request.nextUrl.searchParams.get("day");
  if (!isDate(day)) return bad("day must be YYYY-MM-DD");
  return Response.json(await getDay(day));
}
