---
name: lumina-ui
description: Zero-mistake, pit-of-success Pure Axon Desktop UI builder using `std::lumina` (Lumina v4 Direct2D 1.1 + 12 WCAG-AA themes + 66 Lucide icons + 7-viewport x 22-detector UI Doctor). Activate whenever building, editing, styling, fixing, or reviewing ANY Axon desktop GUI, dashboard, form, chart, modal, or Lumina `.ax` application.
---

# `lumina-ui` — Zero-Mistake Pit-of-Success Desktop UI Guide (`std::lumina` v4)

Build fast, browser-grade native desktop apps in **100% Pure Axon (`.ax`)** (~4–38 MB RAM, 0.00% idle CPU, Direct2D 1.1 GPU) with **zero raw HTML/CSS boilerplate** and **zero broken JS strings**.

- **Mandatory Rules:** Follow [`.agents/rules/lumina-ui-rules.md`](../../rules/lumina-ui-rules.md).
- **Deep Reference & 13-Bug Playbook:** Read [`docs/guides/LUMINA_UI_MASTER_GUIDE.md`](../../../docs/guides/LUMINA_UI_MASTER_GUIDE.md) whenever debugging engine internals, custom CSS, or responsive layout.

---

## 1. Copy-Paste 40-Line Starter Template (Zero Raw HTML / Zero JS Quotes)

Use `lumina_workspace` + `"cmd:arg"` shorthand + `lumina_switch_view` + `lumina_switch_theme` + `lumina_toast` + `lumina_verify`. Never hand-write `<div class="lm-shell">` or `onclick="axon.invoke(...)"`!

```axon
use std::os
use std::str
use std::lumina

fn build_nav(tab: i64) -> str {
    return lumina_nav_item("nav-0", "Overview", "home", tab == 0, "tab:0")
        + lumina_nav_item("nav-1", "Settings", "sliders", tab == 1, "tab:1")
}

fn build_view(tab: i64, theme_id: i64, gpu_on: bool, vol: i64) -> str {
    if tab == 0 {
        stats := lumina_grid(3, 12,
            lumina_stat_card("GPU FRAME", "2.1 ms", "480 FPS", true)
            + lumina_stat_card("MEMORY", "18.4 MB", "-12%", true)
            + lumina_stat_card("UI DOCTOR", "100/100", "7 viewports", true)
        )
        chart := lumina_card("Throughput", lumina_area_chart_svg("12,28,45,62,84,96", "Mon|Tue|Wed|Thu|Fri|Sat"), "Direct2D 1.1 GPU")
        tbl := lumina_card("Jobs", lumina_table("Task|Status|Time",
            lumina_table_row("Compile|Done|18 ms", true)
            + lumina_table_row("UI Doctor|100/100|4 ms")
        ))
        return lumina_col(14, stats + lumina_grid(2, 14, chart + tbl))
    }
    prefs := lumina_card("Preferences",
        lumina_col(12,
            lumina_theme_picker("app-themes", theme_id, "theme")
            + lumina_switch("sw-gpu", "Hardware D2D 1.1", "GPU-accelerated vector & blur", gpu_on, "toggle:gpu")
            + lumina_slider("sl-vol", "Blur Intensity", 0, 100, vol, 1, "slider:sl-vol")
        )
    )
    return prefs
}

fn main() -> i64 {
    mut theme_id := lumina_theme_id("Linear")
    mut tab := 0
    mut gpu_on := true
    mut vol := 72

    html := lumina_workspace(
        "MyApp", "v1.0", build_nav(tab),
        "Overview", "Native Pure-Axon Desktop UI",
        lumina_button("btn-run", "Run", "primary", "toast:Build succeeded!"),
        build_view(tab, theme_id, gpu_on, vol),
        theme_id, "", "MyApp · Overview", "Theme: Linear"
    )
    mut app := lumina_app("MyApp", 1280, 800, html, theme_id)
    if not lumina_verify(mut app, true) { lumina_close(move app); return 1 } // Mandatory 7-vp x 22-detector gate!
    if not lumina_open(mut app, true) { lumina_close(move app); return 1 }

    while lumina_step(mut app, true) {
        ev := lumina_poll_event(mut app)
        if not ev.has_event { continue }
        if str_eq(ev.cmd, "tab") {
            tab = parse_i64(ev.arg) or 0
            title := if tab == 0 { "Overview" } else { "Settings" }
            _ := lumina_switch_view(mut app, build_nav(tab), build_view(tab, theme_id, gpu_on, vol), title, "MyApp · " + title)
        } else if str_eq(ev.cmd, "theme") {
            tid := parse_i64(ev.arg) or 0
            theme_id = lumina_switch_theme(mut app, tid, "app-themes", "theme", "Theme: " + lumina_theme_spec(tid).name)
        } else if str_eq(ev.cmd, "toggle") and str_eq(ev.arg, "gpu") {
            gpu_on = not gpu_on
        } else if str_eq(ev.cmd, "slider") {
            vol = parse_i64(lumina_sync_slider(mut app, ev.arg)) or vol
        } else if str_eq(ev.cmd, "toast") {
            _ := lumina_toast(mut app, "MyApp", ev.arg, "success")
        }
    }
    lumina_close(move app)
    return 0
}
```

---

## 2. Exact Pit-of-Success API Cheat Sheet (Never Guess Signatures!)

### App Shell & State Updaters (Zero Boilerplate)
| Function | Purpose |
|---|---|
| `lumina_workspace(brand, badge, nav_html, title, subtitle, topbar_right, view_html, theme_id=0, sidebar_footer="", status_left="", status_right="", extra_css="")` | Full page + theme CSS + `#lm-nav`, `#lm-view`, `#lm-content`, `#lm-topbar-title`, `#lm-status-left/right`, `#lm-toasts`, `#lm-modal-slot` |
| `lumina_app(title, width, height, html, theme_id=0)` | Create `LuminaApp` (headless-ready for `lumina_verify`) |
| `lumina_verify(mut app, print_report=true) -> bool` | Runs 7 viewports (`390..1920px`) × 22 detectors (layout, overlap, clip, hit-test, WCAG AA, duplicate IDs, broken handlers). Prints Markdown fix report if `false`. |
| `lumina_switch_view(mut app, nav_html, view_html, title="", status_left="") -> bool` | Atomically swaps `#lm-nav` + `#lm-view`, resets `#lm-content` scroll, updates title & statusbar |
| `lumina_switch_theme(mut app, theme_id, picker_id="", picker_cmd="theme", status_right="") -> i64` | Hot-swaps theme + Win11 DWM titlebar + refreshes `lumina_theme_picker(picker_id, ...)` with zero duplicate IDs |
| `lumina_toast(mut app, title, msg, variant="info") -> bool` | Shows toast (dismiss X button handled automatically inside `lumina_poll_event`!) |
| `lumina_modal_show(mut app, title, body_html, footer_html="") -> bool` | Opens modal in `#lm-modal-slot` (`_lm_modal_close` handled automatically!) |
| `lumina_sync_slider(mut app, slider_id) -> str` | Reads slider value, updates `<slider_id>-val`, returns value string |
| `lumina_theme_id(name) -> i64` | Name -> ID: `"Obsidian"`(0), `"Midnight"`(1), `"Nord"`(2), `"Dracula"`(3), `"Emerald"`(4), `"Daylight"`(5), `"RosePine"`(6), `"TokyoNight"`(7), `"Linear"`(8), `"AppleLight"`(9), `"Catppuccin"`(10), `"AmberGlass"`(11) |
| `lumina_action(cmd, arg="") -> str` | Safe quote-escaped `axon.invoke('cmd','arg')` (or just pass `"cmd:arg"` / `"cmd"` directly to ANY widget!) |

### Layout & Display Widgets
- **Containers:** `lumina_grid(cols, gap_px, children)`, `lumina_auto_grid(min_col_px, gap_px, children)`, `lumina_row(gap_px, children)`, `lumina_col(gap_px, children)`, `lumina_card(title, body, subtitle="", footer="", id="")`, `lumina_glass_card(title, body, accent="#6366F1", id="")`, `lumina_divider()`
- **Metrics & Data:** `lumina_stat_card(label, value, delta="", positive=true, value_id="")`, `lumina_table(cols_pipe, rows_html)`, `lumina_table_row(cells_pipe, highlight=false)`, `lumina_kv_row(key, val, val_id="")`, `lumina_progress(id, pct, label="", color_hex="")`, `lumina_code_block(code, lang="axon")`, `lumina_empty_state(title, desc, action_html="")`
- **Charts (Responsive `width:100%` SVG):** `lumina_area_chart_svg(csv, labels_pipe="", stroke="#6366F1", fill="#6366F128", w=360, h=140)`, `lumina_bar_chart_svg(csv, accent="#6366F1", w=320, h=120)`, `lumina_donut_chart_svg(pct, label="", accent="#38BDF8", size_px=96)`, `lumina_sparkline_svg(csv, stroke="#38BDF8", fill="#38BDF828", w=240, h=64)`
- **Badges, Avatars & Feed:** `lumina_badge(text, variant="neutral|accent|success|warn|danger")`, `lumina_kbd(keys)`, `lumina_avatar(initials, size_px=36, status="", color="#6366F1")`, `lumina_avatar_group(initials_pipe, size_px=32, max_show=4)`, `lumina_callout(title, body, variant="info|success|warn|danger", icon="")`, `lumina_alert(title, msg, variant)`, `lumina_chat_bubble(role="user|ai", author, msg, time="", avatar="")`, `lumina_timeline(items)`, `lumina_timeline_item(title, desc, time="", status="accent")`, `lumina_tooltip(content_html, tip_text)`

### Interactive Controls (ALL accept `"cmd:arg"`, `"cmd"`, or `lumina_action(cmd, arg)`!)
- `lumina_nav_item(id, label, icon="", active=false, action="", badge="")`
- `lumina_button(id, label, variant="primary|secondary|ghost|danger", action="")`
- `lumina_icon_button(id, icon_name, aria_label, variant="ghost", action="")`
- `lumina_switch(id, label, desc="", checked=false, action="")`
- `lumina_checkbox(id, label, checked=false, action="")`
- `lumina_radio_group(name, options_pipe, selected="", action="")`
- `lumina_slider(id, label, min_v, max_v, val, step=1, action="")`
- `lumina_select(id, label, options_pipe, selected_val="", action="")`
- `lumina_input(id, placeholder, value="", label="")` / `lumina_password_input(id, placeholder, label="")` / `lumina_textarea(id, placeholder, value="", label="", rows=4)` / `lumina_search_input(id, placeholder)`
- `lumina_chip(id, label, active=false, action="", icon_name="")` / `lumina_segmented_control(id, options_pipe, active_idx=0, cmd_name="segment")` / `lumina_pagination(id, current_page, total_pages, cmd_name="page")`
- `lumina_accordion(id, title, body_html, expanded=false, action="")` / `lumina_dropzone(id, title, subtitle, action="")` / `lumina_theme_picker(id, active_theme_id=0, cmd_name="theme")`

### Common Built-in Lucide Icon Names (`lumina_icon(name, size_px=16)`)
`home`, `chart`, `sparkles`, `sliders`, `settings`, `search`, `bell`, `moon`, `sun`, `code`, `shield`, `layers`, `bolt`, `check`, `check-circle`, `x`, `info`, `alert-triangle`, `plus`, `minus`, `trash`, `edit`, `copy`, `download`, `upload`, `folder`, `file`, `terminal`, `database`, `cpu`, `activity`, `play`, `pause`, `refresh`, `lock`, `unlock`, `user`, `users`, `mail`, `send`, `star`, `heart`, `filter`, `chevron-right`, `chevron-down`, `arrow-right`, `external-link`, `menu`, `globe`

---

## 3. Mandatory Pre-Ship Verification Loop (NEVER Skip!)

Before declaring ANY Lumina UI done:
1. **Static Check:** `.\bin\axc.exe check <app.ax>` -> MUST exit `0` (`0` errors).
2. **Headless 7-Viewport × 22-Detector Gate:** Ensure `lumina_verify(mut app, true)` returns `true` for EVERY tab/view of your app (tests `390px..1920px` + hit-test clickability + WCAG AA + duplicate IDs + broken event handlers).
3. **Never write raw HTML pills/tables/buttons** when a `lumina_*` widget exists — widgets guarantee hardware DirectWrite centering, XSS escaping, theme contrast, and responsive wrapping.
