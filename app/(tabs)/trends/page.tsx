"use client";
import { ComingSoon } from "@/components/ComingSoon";
import { COPY } from "@/lib/copy";

export default function Trends() {
  return <ComingSoon line={COPY.trends} note="closeness, range charts and day/week/month comparisons land in phase 3. everything you log now will show up there." />;
}
