import { useClerk } from "@clerk/tanstack-react-start"
import {
  ArrowLeft,
  ArrowUpRight,
  CircleUserRound,
  FileText,
  Keyboard,
  MessageSquare,
  Monitor,
  Moon,
  PanelsTopLeft,
  Sun,
} from "lucide-react"
import { useContext, useState, type ReactNode } from "react"
import { Button } from "@workspace/ui/components/button"
import { Switch } from "@workspace/ui/components/switch"
import { Logo } from "../logo"
import { useTheme } from "../theme-provider"
import { PreferencesContext, type Preferences } from "./preferences"
import "./settings-page.css"

const sections = [
  ["Appearance", Sun],
  ["Workspace", PanelsTopLeft],
  ["Notes", FileText],
  ["Chat", MessageSquare],
  ["Shortcuts", Keyboard],
  ["Account", CircleUserRound],
] as const

function Row({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b py-4 text-sm font-medium">
      <div>
        {title}
        {hint && (
          <p className="mt-1 text-[13px] font-normal text-muted-foreground">
            {hint}
          </p>
        )}
      </div>
      {children}
    </div>
  )
}

function Choice<T extends string | number>({
  title,
  hint,
  value,
  options,
  onChange,
}: {
  title: string
  hint: string
  value: T
  options: [T, string][]
  onChange: (value: T) => void
}) {
  return (
    <Row title={title} hint={hint}>
      <select
        aria-label={title}
        className="max-w-36 rounded-md border bg-popover px-2 py-1.5 text-[13px] shadow-xs"
        value={value}
        onChange={(event) =>
          onChange(options[event.currentTarget.selectedIndex][0])
        }
      >
        {options.map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </Row>
  )
}

export function SettingsPage({
  update,
  saveFailed,
  onClose,
}: {
  update: (change: Partial<Preferences>) => void
  saveFailed: boolean
  onClose: () => void
}) {
  const prefs = useContext(PreferencesContext)
  const { theme, setTheme } = useTheme()
  const { openUserProfile, signOut, user } = useClerk()
  const [active, setActive] = useState<string>("Appearance")
  const [themeFailed, setThemeFailed] = useState(false)
  return (
    <div
      className="settings-page fixed inset-0 z-50 flex flex-col bg-background md:flex-row"
      role="dialog"
      aria-label="Settings"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.defaultPrevented) onClose()
      }}
    >
      <aside className="flex shrink-0 flex-col border-b bg-sidebar p-3 md:w-59 md:border-r md:border-b-0">
        <div className="mb-2 flex items-center justify-between md:mb-9 md:mt-2">
          <div className="flex items-center gap-1 px-2 font-semibold tracking-tight">
            <Logo decorative className="h-7" />
            Noema
          </div>
          <Button variant="ghost" size="sm" autoFocus onClick={onClose}>
            <ArrowLeft />
            Back
          </Button>
        </div>
        <nav
          aria-label="Settings sections"
          className="grid grid-cols-3 gap-0.5 md:grid-cols-1"
        >
          {sections.map(([name, Icon]) => (
            <button
              key={name}
              aria-current={active === name ? "location" : undefined}
              className="flex items-center justify-center gap-1 rounded-md py-2 text-xs font-medium hover:bg-sidebar-accent/60 aria-[current]:bg-sidebar-accent md:justify-start md:gap-2.5 md:px-3 md:text-[13px]"
              onClick={() =>
                document
                  .getElementById(name)
                  ?.scrollIntoView({ block: "start" })
              }
            >
              <Icon className="size-4" />
              {name}
            </button>
          ))}
        </nav>
        {(saveFailed || themeFailed) && (
          <p role="alert" className="p-3 text-sm text-destructive">
            Couldn't save changes in this browser.
          </p>
        )}
      </aside>
      <main
        className="min-h-0 flex-1 overflow-y-auto"
        onScroll={(event) => {
          const headings = event.currentTarget.querySelectorAll("h2")
          const top = event.currentTarget.getBoundingClientRect().top
          let current = "Appearance"
          for (const heading of headings)
            if (heading.getBoundingClientRect().top - top < 50)
              current = heading.innerText
          setActive(current)
        }}
      >
        <div className="mx-auto max-w-[728px] space-y-9 px-5 pt-7 pb-[max(0px,calc(100dvh-230px))] md:px-6 md:pt-14">
          <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
          <section>
            <h2 id="Appearance">Appearance</h2>
            <fieldset>
              <legend className="mt-4 mb-3 pt-3 text-sm font-medium">
                Theme
              </legend>
              <div className="grid grid-cols-3 gap-3 md:gap-4">
                {(
                  [
                    ["light", "Light", Sun],
                    ["dark", "Dark", Moon],
                    ["system", "System", Monitor],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <label className="cursor-pointer" key={id}>
                    <input
                      className="peer sr-only"
                      type="radio"
                      name="theme"
                      checked={theme === id}
                      onChange={() => {
                        try {
                          setTheme(id)
                          setThemeFailed(false)
                        } catch {
                          setThemeFailed(true)
                        }
                      }}
                    />
                    <span className="relative block h-20 overflow-hidden rounded-lg border peer-checked:outline-2 peer-checked:outline-offset-2 peer-focus-visible:ring-5 peer-focus-visible:ring-ring md:h-28">
                      {id !== "dark" && <span className="theme-sample" />}
                      {id !== "light" && (
                        <span className="theme-sample night" />
                      )}
                    </span>
                    <span className="mt-3 flex items-center justify-center gap-1.5 text-[13px] font-medium">
                      <Icon className="size-4" />
                      {label}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </section>
          <section>
            <h2 id="Workspace">Workspace</h2>
            <Choice<Preferences["panel"]>
              title="Note panel"
              hint="Choose what opens when you show the side panel."
              value={prefs.panel}
              options={[
                ["last", "Last used"],
                ["chat", "Chat"],
                ["properties", "Properties"],
                ["history", "Version history"],
              ]}
              onChange={(panel) => update({ panel })}
            />
            <Choice<Preferences["recent"]>
              title="Recent items"
              hint="Number of sidebar items before “Show more”."
              value={prefs.recent}
              options={[
                [5, "5"],
                [10, "10"],
                [15, "15"],
                [0, "Hide"],
              ]}
              onChange={(recent) => update({ recent })}
            />
          </section>
          <section>
            <h2 id="Notes">Notes</h2>
            <Row
              title="Automatic note titles"
              hint="Let AI name untitled notes after you start writing."
            >
              <Switch
                aria-label="Automatic note titles"
                checked={prefs.autoTitle}
                onCheckedChange={(autoTitle) => update({ autoTitle })}
              />
            </Row>
            <Choice<Preferences["width"]>
              title="Page width"
              hint="Set the reading width for all notes."
              value={prefs.width}
              options={[
                ["standard", "Standard"],
                ["wide", "Wide"],
                ["full", "Full width"],
              ]}
              onChange={(width) => update({ width })}
            />
            <Choice<Preferences["size"]>
              title="Text size"
              hint="Adjust the body text in the editor."
              value={prefs.size}
              options={[
                ["small", "Small"],
                ["medium", "Medium"],
                ["large", "Large"],
              ]}
              onChange={(size) => update({ size })}
            />
            <article
              className="mt-4 rounded-lg bg-sidebar p-5 leading-relaxed"
              style={{
                fontSize: { small: 14, medium: 16, large: 18 }[prefs.size],
                maxWidth: { standard: "68%", wide: "85%", full: "100%" }[
                  prefs.width
                ],
              }}
            >
              <strong>Field notes</strong>
              <p className="mt-2">
                The best interviews start with a story. Ask about the last time
                someone changed their routine and what made them try something
                new.
              </p>
            </article>
          </section>
          <section>
            <h2 id="Chat">Chat</h2>
            <Row
              title="Send with Enter"
              hint="Shift + Enter adds a new line. When off, send with ⌘ or Ctrl + Enter."
            >
              <Switch
                aria-label="Send with Enter"
                checked={prefs.sendOnEnter}
                onCheckedChange={(sendOnEnter) => update({ sendOnEnter })}
              />
            </Row>
          </section>
          <section>
            <h2 id="Shortcuts">Shortcuts</h2>
            {[
              ["Search workspace", "⌘ K"],
              ["Toggle sidebar", "⌘ \\"],
              ["Toggle side panel", "⌘ ."],
              ["Open settings", "⌘ ,"],
            ].map(([title, keys]) => (
              <Row key={title} title={title}>
                <kbd className="rounded-md border bg-popover px-2 py-1">
                  {keys}
                </kbd>
              </Row>
            ))}
          </section>
          <section>
            <h2 id="Account">Account</h2>
            <Row
              title="Manage account"
              hint={user?.primaryEmailAddress?.emailAddress}
            >
              <Button
                size="sm"
                variant="outline"
                onClick={() => openUserProfile()}
              >
                Manage <ArrowUpRight />
              </Button>
            </Row>
            <Row title="Sign out" hint="End this session on this device.">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void signOut({ redirectUrl: "/" })}
              >
                Sign out
              </Button>
            </Row>
          </section>
        </div>
      </main>
    </div>
  )
}
