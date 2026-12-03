import type { ReactNode } from "react";
import { ArrowDownWideNarrow, ListFilter, MoreVertical } from "lucide-react";
import { Button } from "./ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "./ui/dropdown-menu";

export function RecordMenu({ label, kind, children }: {
  label: string; kind: "filter" | "sort" | "actions"; children: ReactNode;
}) {
  const Icon = kind === "filter" ? ListFilter : kind === "sort" ? ArrowDownWideNarrow : MoreVertical;
  return <DropdownMenu modal={false}>
    <DropdownMenuTrigger asChild>
      <Button variant="ghost" aria-label={label} className={kind === "actions" ? "record-overflow" : "record-control"}
        onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
        <Icon size={16} strokeWidth={1.5} aria-hidden="true" />{kind !== "actions" && label}
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="record-menu" onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
      {children}
    </DropdownMenuContent>
  </DropdownMenu>;
}

export function RecordOptions({ label, value, options, onChange }: {
  label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void;
}) {
  return <DropdownMenuRadioGroup aria-label={label} value={value} onValueChange={onChange}>
    <DropdownMenuLabel className="record-menu-label">{label}</DropdownMenuLabel>
    {options.map(([key, text]) => <DropdownMenuRadioItem key={key} value={key} className="record-option">{text}</DropdownMenuRadioItem>)}
  </DropdownMenuRadioGroup>;
}
