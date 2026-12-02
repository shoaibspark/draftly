import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn, initials } from "@/lib/utils";

export function UserAvatar({
  name,
  color,
  className,
}: {
  name: string;
  color?: string | null;
  className?: string;
}) {
  return (
    <Avatar className={cn("size-8", className)}>
      <AvatarFallback
        className="text-[11px] font-semibold tracking-wide text-white"
        style={{ backgroundColor: color ?? "#64748b" }}
      >
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
