"use client"

import { signOut } from "@/app/auth/actions"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { ProfileSummary } from "@/lib/types"

export function AccountMenu({ profile }: { profile: ProfileSummary }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" className="h-auto w-full justify-start px-2 py-2 text-left" />
        }
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-zinc-900">{profile.displayName}</span>
          <span className="block truncate text-xs text-zinc-500">{profile.email}</span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel>
          <span className="block truncate">{profile.displayName}</span>
          <span className="block truncate text-xs font-normal text-zinc-500">{profile.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void signOut()}>Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
