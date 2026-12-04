"use client"

import { signOut } from "@/app/auth/actions"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { ProfileSummary } from "@/lib/types"

export function AccountMenu({ profile, compact = false }: { profile: ProfileSummary; compact?: boolean }) {
  const initial = profile.displayName.slice(0, 1).toUpperCase() || "A"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            className={compact ? "size-9 px-0" : "h-auto w-full justify-start gap-2.5 px-2 py-2 text-left"}
          />
        }
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#18181B] text-xs font-semibold text-white">
          {initial}
        </span>
        {compact ? null : (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-[#111827]">{profile.displayName}</span>
            <span className="block truncate text-xs text-[#6B7280]">{profile.email}</span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="block truncate">{profile.displayName}</span>
            <span className="block truncate text-xs font-normal text-[#6B7280]">{profile.email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void signOut()}>Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
