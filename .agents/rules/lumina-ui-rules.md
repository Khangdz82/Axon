# Lumina Desktop UI Coding Rules (Zero-Mistake Agent Contract)

Apply these rules automatically whenever creating, editing, or fixing ANY desktop UI using `std::lumina` (`*.vyn`). Read [`.agents/skills/lumina-ui/SKILL.md`](../skills/lumina-ui/SKILL.md) before coding.

1. **Use `lumina_workspace(...)`, NEVER hand-assemble raw shells:**
   - `lumina_workspace` guarantees canonical slot IDs (`#lm-nav`, `#lm-view`, `#lm-content`, `#lm-topbar-title`, `#lm-status-left`, `#lm-status-right`, `#lm-toasts`, `#lm-modal-slot`) + theme stylesheet + toast/modal mounts.
   - Switch tabs/pages via `lumina_switch_view(mut app, nav_html, view_html, title, status_left)` (automatically resets `#lm-content` scroll and updates header/nav/view atomically).
   - Switch themes via `lumina_switch_theme(mut app, tid, picker_id, "theme", status_right)` (never replace a picker element with another wrapper sharing the same ID).
   - Show notifications via `lumina_toast(mut app, title, msg, variant)` and modals via `lumina_modal_show(mut app, title, body, footer)` — dismiss/close events are auto-handled inside `lumina_poll_event`.

2. **ZERO hand-written `onclick="vyn.invoke('...','...')"` strings:**
   - Pass clean shorthand `"cmd:arg"` (e.g. `"tab:1"`, `"toggle:gpu"`, `"slider:sl-vol"`, `"toast:Saved!"`) or `"cmd"` directly to ANY `lumina_*` interactive widget, or use `lumina_action(cmd, arg)` for dynamic strings containing `:`.
   - NEVER write raw JS function calls (`onclick="handleSave()"`) without a `<script>` definition — UI Doctor Detector #22 (`E_BAD_EVENT_HANDLER`) will reject them.

3. **ZERO raw HTML for widgets that exist in `std::lumina`:**
   - Use `lumina_table` + `lumina_table_row`, `lumina_card`, `lumina_badge`, `lumina_kbd`, `lumina_avatar`, `lumina_button`, `lumina_switch`, `lumina_slider`, `lumina_select`, `lumina_chip`, `lumina_area_chart_svg`, `lumina_bar_chart_svg`, `lumina_donut_chart_svg`, `lumina_chat_bubble`, `lumina_callout`.
   - Every widget guarantees XSS escaping, WCAG AA contrast across all 12 dark/light themes, DirectWrite sub-pixel centering, and `flex-shrink: 0` protection.

4. **Every element `id` MUST be globally unique in the active DOM:**
   - Never reuse the same `id` across two visible widgets or nested containers — UI Doctor Detector #21 (`E_DUPLICATE_ID`) enforces uniqueness.

5. **Responsive Layout Guardrails (390px..1920px):**
   - Never set fixed `max-width` on full-width SVG charts (`width: 100%` only).
   - Never set `height: 100vh` on inner cards or nested panels; keep fixed-size avatars/donuts/badges/buttons with `shrink-0`.
   - Use `lumina_grid(cols, gap, children)` or `lumina_auto_grid(min_px, gap, children)` — they auto-collapse cleanly on narrow viewports.
   - Always sync sliders via `lumina_sync_slider(mut app, ev.arg)`.

6. **Mandatory Pre-Ship Gate (`vync check` + `lumina_verify`):**
   - Run `.\bin\vync.exe check <file.vyn>` (`0` errors).
   - Verify `lumina_verify(mut app, true)` returns `true` (0 critical, 0 error across all 7 viewports `390..1920px` and all 22 detectors) on every major view before completing the task.
