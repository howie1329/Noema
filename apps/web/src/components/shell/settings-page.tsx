import { useClerk } from "@clerk/tanstack-react-start"
import {
  Check,
  CircleUserRound,
  FileText,
  Keyboard,
  MessageSquare,
  Search,
  Settings,
  X,
  ArrowUpRight,
} from "lucide-react"
import { useContext, useState, useEffect, useRef, type ReactNode } from "react"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from "@workspace/ui/components/dialog"
import { Kbd } from "@workspace/ui/components/kbd"
import { Switch } from "@workspace/ui/components/switch"
import { useTheme } from "../theme-provider"
import { defaults, PreferencesContext, type Preferences } from "./preferences"
import "./settings-page.css"

const sections = [
  ["General", Settings],
  ["Editor", FileText],
  ["AI & Chat", MessageSquare],
  ["Shortcuts", Keyboard],
  ["Account", CircleUserRound],
] as const
type Section = (typeof sections)[number][0]
type Theme = ReturnType<typeof useTheme>["theme"]
const themes = ["light", "dark", "system"] as const
type SettingsProps = {
  open: boolean
  account: string
  update: (change: Partial<Preferences>) => void
  saveFailed: boolean
  onClose: () => void
}

export function SettingsPage({ open, ...props }: SettingsProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) props.onClose()
      }}
    >
      <DialogContent className="settings-page" showCloseButton={false}>
        <DialogDescription className="sr-only">
          Manage appearance, writing, chat and account preferences.
        </DialogDescription>
        {open && <SettingsBody key={props.account} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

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
    <div className="settings-row">
      <div className="min-w-0 font-medium">
        {title}
        {hint && (
          <p className="mt-1 text-xs font-normal text-muted-foreground">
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
  hint?: string
  value: T
  options: [T, string][]
  onChange: (value: T) => void
}) {
  return (
    <Row title={title} hint={hint}>
      <select
        aria-label={title}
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

function Segments<T extends string>({
  title,
  value,
  options,
  onChange,
}: {
  title: string
  value: T
  options: [T, string][]
  onChange: (value: T) => void
}) {
  return (
    <Row title={title}>
      <div className="settings-segments" role="radiogroup" aria-label={title}>
        {options.map(([id, label]) => (
          <label key={id}>
            <input
              className="sr-only"
              type="radio"
              name={title}
              checked={id === value}
              onChange={() => onChange(id)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </Row>
  )
}

function Appearance({
  theme,
  choose,
}: {
  theme: Theme
  choose: (value: Theme) => void
}) {
  const [dark, setDark] = useState(
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
  )
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const sync = () => setDark(media.matches)
    media.addEventListener("change", sync)
    return () => media.removeEventListener("change", sync)
  }, [])
  return (
    <fieldset>
      <legend>Appearance</legend>
      <div className="grid grid-cols-3 gap-3">
        {themes.map((id) => (
          <label key={id} className="settings-theme">
            <input
              type="radio"
              className="sr-only"
              name="theme"
              checked={theme === id}
              onChange={() => choose(id)}
            />
            <span className="theme-preview" aria-hidden>
              {id !== "dark" && (
                <span className="theme-sample">
                  <i />
                  <i />
                  <i />
                </span>
              )}
              {id !== "light" && (
                <span className="theme-sample night">
                  <i />
                  <i />
                  <i />
                </span>
              )}
              {theme === id && <Check className="theme-check" />}
            </span>
            {id === "system" ? "System" : id === "light" ? "Light" : "Dark"}
            {id === "system" && theme === id && (
              <span className="text-xs text-muted-foreground">
                {" "}
                · {dark ? "Dark" : "Light"}
              </span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function SettingsBody({
  account,
  update,
  saveFailed,
  onClose,
}: Omit<SettingsProps, "open">) {
  const prefs = useContext(PreferencesContext)
  const { theme, setTheme } = useTheme()
  const { user, openUserProfile, signOut } = useClerk()
  const key = "noema.settings.section." + account
  const [active, setActive] = useState<Section>(() => {
    try {
      const stored = localStorage.getItem(key)
      return sections.find(([name]) => name === stored)?.[0] ?? "General"
    } catch {
      return "General"
    }
  })
  const [query, setQuery] = useState("")
  const [shortcutQuery, setShortcutQuery] = useState("")
  const [failedTheme, setFailedTheme] = useState<Theme | null>(null)
  const pane = useRef<HTMLDivElement>(null)
  function navigate(name: Section) {
    setQuery("")
    setShortcutQuery("")
    setActive(name)
    if (pane.current) pane.current.scrollTop = 0
    try {
      localStorage.setItem(key, name)
    } catch {
      /* Section recall is optional. */
    }
  }
  function choose(value: Theme) {
    try {
      setTheme(value)
      setFailedTheme(null)
    } catch {
      setFailedTheme(value)
    }
  }
  const term = query.trim().toLowerCase()
  const mac = /Mac|iPhone|iPad/.test(navigator.platform)
  const mod = mac ? "⌘" : "Ctrl"
  const shortcuts = [
    ["Workspace", "Search workspace", mod + " K"],
    ["Workspace", "Open settings", mod + " ,"],
    ...(mac
      ? [
          ["Workspace", "Toggle sidebar", "⌘ \\"],
          ["Workspace", "Toggle right panel", "⌘ ."],
        ]
      : []),
    ["Editor", "Bold", mod + " B"],
    ["Editor", "Italic", mod + " I"],
    ["Editor", "Undo", mod + " Z"],
    ["Chat", "Send message", prefs.sendOnEnter ? "Enter" : mod + " Enter"],
    ["Chat", "New line", prefs.sendOnEnter ? "Shift Enter" : "Enter"],
  ]
  const results = shortcuts.filter((row) =>
    row.join(" ").toLowerCase().includes(shortcutQuery.trim().toLowerCase()),
  )
  const settings: [Section, string, ReactNode, string?][] = [
    [
      "General",
      "Appearance theme light dark system",
      <Appearance theme={theme} choose={choose} />,
    ],
    [
      "General",
      "Workspace default right panel sidebar last used ask noema details properties history",
      <Choice<Preferences["panel"]>
        title="Default right panel"
        value={prefs.panel}
        options={[
          ["last", "Last used"],
          ["chat", "Ask Noema"],
          ["properties", "Details"],
          ["history", "History"],
        ]}
        onChange={(panel) => update({ panel })}
      />,
      "Workspace",
    ],
    [
      "General",
      "Workspace recent items sidebar show more hide",
      <Choice<Preferences["recent"]>
        title="Recent items"
        hint="Items shown in the sidebar before “Show more”."
        value={prefs.recent}
        options={[
          [5, "5"],
          [10, "10"],
          [15, "15"],
          [0, "Hide"],
        ]}
        onChange={(recent) => update({ recent })}
      />,
    ],
    [
      "Editor",
      "Writing page width notes standard wide full",
      <Segments<Preferences["width"]>
        title="Page width"
        value={prefs.width}
        options={[
          ["standard", "Standard"],
          ["wide", "Wide"],
          ["full", "Full width"],
        ]}
        onChange={(width) => update({ width })}
      />,
    ],
    [
      "Editor",
      "Writing text size font small medium large",
      <Segments<Preferences["size"]>
        title="Text size"
        value={prefs.size}
        options={[
          ["small", "Small · 14px"],
          ["medium", "Medium · 16px"],
          ["large", "Large · 18px"],
        ]}
        onChange={(size) => update({ size })}
      />,
    ],
    [
      "Editor",
      "Preview reset defaults",
      <>
        <h3>Preview</h3>
        <div className="settings-preview">
          <article
            style={{
              fontSize: { small: 14, medium: 16, large: 18 }[prefs.size],
              width: { standard: "68%", wide: "85%", full: "100%" }[
                prefs.width
              ],
            }}
          >
            <h4>Field notes</h4>
            <p>
              The best interviews start with a story. Ask about the last time
              someone changed their routine.
            </p>
            <ul className="list-disc pl-5">
              <li>What prompted the change?</li>
              <li>What happened next?</li>
            </ul>
          </article>
        </div>
        <div className="mt-3 flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            disabled={
              prefs.width === defaults.width && prefs.size === defaults.size
            }
            onClick={() =>
              update({ width: defaults.width, size: defaults.size })
            }
          >
            Reset editor defaults
          </Button>
        </div>
      </>,
    ],
    [
      "AI & Chat",
      "Automatic note titles generate name",
      <Row
        title="Automatic note titles"
        hint="Let AI name untitled notes after you start writing."
      >
        <Switch
          aria-label="Automatic note titles"
          checked={prefs.autoTitle}
          onCheckedChange={(autoTitle) => update({ autoTitle })}
        />
      </Row>,
    ],
    [
      "AI & Chat",
      "Send with Enter message keyboard",
      <Row
        title="Send with Enter"
        hint={
          prefs.sendOnEnter
            ? "Shift + Enter adds a new line."
            : "Press " + mod + " + Enter to send. Enter adds a new line."
        }
      >
        <Switch
          aria-label="Send with Enter"
          checked={prefs.sendOnEnter}
          onCheckedChange={(sendOnEnter) => update({ sendOnEnter })}
        />
      </Row>,
    ],
    [
      "Account",
      "Profile email manage account",
      <div className="flex items-center gap-3 border-b py-4">
        {user?.imageUrl ? (
          <img src={user.imageUrl} alt="" className="size-10 rounded-full" />
        ) : (
          <CircleUserRound className="size-9" />
        )}
        <div className="min-w-0 flex-1">
          <strong>{user?.fullName || user?.username || "Noema account"}</strong>
          <p className="truncate text-xs text-muted-foreground">
            {user?.primaryEmailAddress?.emailAddress}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            onClose()
            openUserProfile()
          }}
        >
          Manage <ArrowUpRight />
        </Button>
      </div>,
    ],
    [
      "Account",
      "Sign out logout",
      <Row title="Sign out" hint="End your session on this device.">
        <Button
          size="sm"
          variant="outline"
          onClick={() => void signOut({ redirectUrl: "/" })}
        >
          Sign out
        </Button>
      </Row>,
    ],
  ]
  const matching = settings.filter(([section, text]) =>
    term
      ? term
          .split(/\s+/)
          .every((word) => (section + " " + text).toLowerCase().includes(word))
      : section === active,
  )
  const searchKeys = shortcuts.filter((row) =>
    term
      .split(/\s+/)
      .every((word) =>
        ("shortcuts " + row.join(" ")).toLowerCase().includes(word),
      ),
  )
  const visibleKeys = term ? searchKeys : active === "Shortcuts" ? results : []
  return (
    <>
      <aside>
        <div className="flex items-center justify-between">
          <DialogTitle className="font-sans text-sm font-semibold">
            Settings
          </DialogTitle>
          <DialogClose
            render={
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Close settings"
              />
            }
          >
            <X />
          </DialogClose>
        </div>
        <label className="settings-find">
          <Search className="size-4" />
          <input
            type="search"
            placeholder="Search settings"
            aria-label="Search settings"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              if (pane.current) pane.current.scrollTop = 0
            }}
          />
        </label>
        <nav aria-label="Settings sections">
          {sections.map(([name, Icon]) => (
            <button
              key={name}
              aria-current={!term && name === active ? "page" : undefined}
              onClick={() => navigate(name)}
            >
              <Icon className="size-4" />
              {name}
            </button>
          ))}
        </nav>
      </aside>
      <div
        className="settings-content"
        ref={pane}
        role="region"
        aria-label="Preferences"
      >
        <h2 aria-live="polite">{term ? "Search results" : active}</h2>
        {(saveFailed || failedTheme) && (
          <div
            role="alert"
            className="my-3 flex items-center justify-between gap-2 text-destructive"
          >
            Couldn't save changes in this browser.
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (saveFailed) update({})
                if (failedTheme) choose(failedTheme)
              }}
            >
              Retry
            </Button>
          </div>
        )}
        {matching.map(([section, text, element, heading], i) => (
          <div key={text}>
            {term && section !== matching[i - 1]?.[0] && <h3>{section}</h3>}
            {!term && heading && <h3>{heading}</h3>}
            {element}
          </div>
        ))}
        {!term && active === "Shortcuts" && (
          <label className="settings-find">
            <Search className="size-4" />
            <input
              type="search"
              aria-label="Find a shortcut"
              placeholder="Find a shortcut"
              value={shortcutQuery}
              onChange={(event) => setShortcutQuery(event.target.value)}
            />
          </label>
        )}
        {visibleKeys.map(([group, title, keys], i) => (
          <div key={title}>
            {group !== visibleKeys[i - 1]?.[0] && (
              <h3>
                {term ? "Shortcuts · " : ""}
                {group}
              </h3>
            )}
            <Row title={title}>
              <div className="flex gap-1">
                {keys.split(" ").map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </div>
            </Row>
          </div>
        ))}
        {!matching.length && !visibleKeys.length && (
          <p role="status" className="mt-6 text-muted-foreground">
            {term ? "No matching settings." : "No matching shortcuts."}
          </p>
        )}
        {(term || (active !== "Account" && active !== "Shortcuts")) && (
          <p className="mt-7 text-xs text-muted-foreground">
            Preferences are saved in this browser.
          </p>
        )}
      </div>
    </>
  )
}
