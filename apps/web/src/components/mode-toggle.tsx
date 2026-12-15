import { Monitor, Moon, Sun } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"

import { useTheme } from "@/components/theme-provider"

const modes = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
] as const

export function ModeToggle({ showLabel = false }: { showLabel?: boolean }) {
  const { theme, setTheme } = useTheme()
  const current = modes.find((mode) => mode.value === theme)!

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size={showLabel ? "sm" : "icon-sm"}
            className={
              showLabel
                ? "h-11 text-muted-foreground"
                : "size-7 text-muted-foreground"
            }
            aria-label={`Appearance: ${current.label}`}
          />
        }
      >
        {theme === "system" ? (
          <>
            <Sun className="size-4 dark:hidden" />
            <Moon className="hidden size-4 dark:block" />
          </>
        ) : (
          <current.icon className="size-4" />
        )}
        {showLabel && current.label}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={showLabel ? "end" : "start"}
        className="min-w-36 rounded-xl"
      >
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
          {modes.map(({ value, label, icon: Icon }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              <Icon /> {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
