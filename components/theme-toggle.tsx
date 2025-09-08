"use client"

import { useTheme } from "next-themes"
import { Moon, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useEffect, useState } from "react"
import {MoonStarsIcon, SunIcon} from "@phosphor-icons/react";

export function ThemeToggle() {
  const { theme, setTheme, resolvedTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const isDark = (resolvedTheme ?? theme) === "dark"

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Toggle theme"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="rounded-full"
    >
      {/*<Sun className="size-5 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0 duration-400" />*/}
      {/*<Moon className="absolute size-5 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />*/}
      <SunIcon size={32} weight="duotone" className="size-5 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0 duration-400" />
      <MoonStarsIcon size={32} weight="duotone" className="absolute size-5 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
      <span className="sr-only">Toggle theme</span>
    </Button>
  )
}
