"use client";
import { ComingSoon } from "@/components/ComingSoon";
import { COPY } from "@/lib/copy";

export default function Activity() {
  return <ComingSoon line={COPY.activity} note="your 45-day Strava calendar lands in phase 2." />;
}
