import { BadgeCheck } from "lucide-react";

export function VerifiedBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`badge-verificado inline-flex items-center gap-xs bg-legal-gold text-white px-sm py-xs rounded-full text-label-sm uppercase tracking-tight ${className}`}
    >
      <BadgeCheck className="w-3.5 h-3.5" strokeWidth={2.5} />
      Verificado
    </span>
  );
}
