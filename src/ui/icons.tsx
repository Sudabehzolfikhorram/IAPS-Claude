import type { SVGProps } from "react";
import { Ship, Truck, TruckFast, Box, Location, Building, Flag } from "iconsax-reactjs";
import type { Mode } from "../data/model";

/** Iconsax has no train; this one follows its linear grid (24px, 1.5 stroke, round caps). */
export function Train({ size = 20, color = "currentColor", variant = "Linear", ...p }: { size?: number; color?: string; variant?: "Linear" | "Bold" } & SVGProps<SVGSVGElement>) {
  const bold = variant === "Bold";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" {...p}>
      <path d="M8 2h8c2.2 0 4 1.8 4 4v8c0 2.2-1.8 4-4 4H8c-2.2 0-4-1.8-4-4V6c0-2.2 1.8-4 4-4Z" stroke={color} strokeWidth="1.5" fill={bold ? color : "none"} />
      <path d="M4 10.5h16" stroke={bold ? "white" : color} strokeWidth="1.5" />
      <path d="M8.5 14.5h.01M15.5 14.5h.01" stroke={bold ? "white" : color} strokeWidth="2.4" strokeLinecap="round" />
      <path d="m8 18-2.5 4M16 18l2.5 4M7 21h10" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function ModeIcon({ mode, size = 18, variant = "Linear", color = "currentColor" }: { mode: Mode; size?: number; variant?: "Linear" | "Bold"; color?: string }) {
  if (mode === "sea") return <Ship size={size} variant={variant} color={color} />;
  if (mode === "rail") return <Train size={size} variant={variant} color={color} />;
  if (mode === "reefer") return <TruckFast size={size} variant={variant} color={color} />;
  return <Truck size={size} variant={variant} color={color} />;
}

export const NodeIcons = { Ship, Train, Truck, Box, Location, Building, Flag };
