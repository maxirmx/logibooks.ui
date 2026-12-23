# Logibooks UI agent rules

## Totals lifecycle and page reads

- Opening a page or pressing browser F5 displays the current saved snapshot immediately, including during processing. Do not wait for totals or initiate repair from page reads.
- Core owns totals, adjusted weights, reconciliation, and automatic box calculations. Display saved aggregate and box values; keep pending-state guards for invalid corrected output.
- Use existing operation-progress polling until terminal completion, including cancellation cleanup, then perform one coordinated reload of register, visible boxes, and the current parcel page. Preserve filters, pagination, and entered values.
- Do not add totals-refresh controls, totals-retry loops, repair queues, or totals notifications. Retain request coalescing, stale-response protection, and unrelated passport/scanner subscriptions.
- Do not offer page-level reload or retry buttons after a page load or terminal connection failure. Use the shared login recovery flow, preserve the current internal URL for sign-in, and show the failure through the login page's alert region. Operation-specific recovery controls may still check the outcome of an operation.
- Keep automatic SignalR reconnection silent across all endpoints. Show user-facing failures when the initial connection fails, automatic reconnect attempts are exhausted, or the feature remains unavailable after reconnecting, subject to the Alta outage exception below.
- The Alta handshake is an optional application status indicator. During an Alta-only connection outage, keep the current page open and use the gray handshake as the only user-facing indication. Record diagnostic information once per outage. Show the access-denied message for a confirmed HTTP 403 and use shared login recovery when Core rejects the session.
- Register headers keep the standalone, leftmost spinner group with `header-actions header-actions-group` and `spinner-border spinner-border-m`. Show it during loading except while a visible operation dialog shows progress. Keep loading flags for action guards and keep spinner visibility independent of totals readiness.

## Copyright headers

- All new files must include the project's copyright header, using comments appropriate to the file format. Migration files are exempt.

These instructions apply to the entire repository. Follow them for every new feature, refactor, bug fix, and test update.

## Error propagation and ownership

- All user-facing messages must be in Russian, including validation, transport, SignalR, browser, framework, import, and background-operation messages. Preserve useful Russian domain explanations and entity identifiers. Never display or append raw technical exception text; use a contextual Russian fallback for unknown failures and retain the original exception for diagnostics.
- Write log messages and diagnostic context in English, including browser console output and `reportError` contexts. Keep user-facing text separate from log messages. Retain the original exception and preserve parameter values verbatim in logs.
- Preserve parameter values verbatim in user messages, including Latin company and document names, filenames, codes, and other identifiers.
- Every user-relevant failure must be displayed exactly once or rethrown to a caller that will display it.
- Store methods may update reactive `error` state, but transport and server failures must still reject. Use `false` or `null` only for legitimate domain outcomes.
- The UI operation closest to the user action owns presentation. Domain stores must not also publish the same notification.
- A helper that catches an error must either handle it completely and return an explicit unsuccessful result, or add context and rethrow it.
- Never leave a promise rejection unobserved. Do not use empty catches or `.catch(() => {})`.
- Expected cancellation, teardown, or unmount failures must use an explicit catch with a comment explaining why no user message is needed. Report unexpected technical failures through `reportError`.
- Never render an `Error` object directly. Use `getErrorMessage` or pass it to `useAlertStore().error`, which normalizes it.

### Local printing availability exception

- `QzUnavailable` is an expected availability condition. Outside printer settings, handle it silently and disable printing, including when QZ is lost during a manual print, reprint, or retry. Do not publish a page alert or technical error for this condition.
- Printing store operations must still reject failures from user-initiated operations. The initiating UI explicitly consumes `QzUnavailable` and may return `false`; it must not report success or automatically replay the label after reconnection.
- Show `QzUnavailable` diagnostics on the printer settings page only while that page is mounted. Background availability checks must not publish stale results after their originating scope exits.
- This exception applies only to `QzUnavailable`, including that code in a wrapped cause. Other printing failures retain the normal propagation, single-presentation, and technical-reporting rules above.

## Message presentation

- Publish application messages through `useAlertStore`; do not introduce page-specific alert stores or custom notification mechanisms.
- The alert area must contain only the message and a small cross (`×`) dismissal button. Do not pass action callbacks or render retry, recovery, navigation, or other operation controls in alerts; use the page's normal controls instead.
- Every route-level list, edit form, settings form, and full-screen dialog must render one `PageAlertRegion` immediately after its `<hr class="hr">` header rule.
- Do not render global alerts at the bottom of forms or tables.
- Put validation messages directly with their fields, on a dedicated row beneath the associated control. They must never participate in the control's horizontal flex row or reduce the control's width. Put general API and load failures in `PageAlertRegion`.
- For compound controls, keep the input and its action buttons in an inner row and place one `FieldError` beneath that row. Render radio- and checkbox-group errors once after the group, never inside repeated options.
- Use `ErrorDialog` only for blocking file/import workflows that require acknowledgement.
- Failed submissions must keep the form open and preserve entered values. Navigate only after confirmed success, except when a partially completed workflow has a documented recovery route.
- The alert store has one active position. Every newly published message replaces the previous one.
- Errors remain visible until dismissed, replaced, cleared by successful route navigation, or dismissed when the modal dialog that published them closes.
- On every modal close path, including unmount, dismiss alerts owned by that modal by their notification ID. Preserve alerts from the parent page or another dialog. Guard asynchronous work against publishing alerts after the modal closes.
- Successful route changes must clear the active alert so messages from the previous page are not retained.

## DTag numbers

- Perform all DTag number format checks, including ДО1, through `dTagFormatControl` in `src/helpers/dTagFormatControl.js`. Use `getDTagDate` from the same helper to display the embedded date.

## Register history labels

- When adding a field or event to register history, give it a Russian display label that uses the terminology familiar to Logibooks users. Add field labels to the mapping in `src/lists/RegisterHistory_List.vue`.

## Boolean flags and nullable strings

- Use the existing checkbox pattern for settings flags such as `exportTo1C` and `monitorInAlta`. Start new forms with `false`, load the saved value for edits, and submit actual booleans, including `false` when unchecked.
- Use standard form bindings for optional strings, including `Field as="select"` for selectors. For clearable fields such as `customerOrderNumber` and `altaDatabaseName`, send `""` to clear the value. An omitted or `null` value leaves the stored value alone. Keep the empty string in the payload when the user clears the control.
- Follow the endpoint's established contract for fields with different update semantics.

## Dialog consistency

- Build modal shells with `AppDialogFrame` and use the shared sizes from `dialog.helpers.js`; do not add page-specific card, title, content, or action-bar styling for a new dialog.
- Open confirmation message boxes through `useAppConfirm`; direct `useConfirm` usage and per-call width or button styling are not allowed.
- Extend the shared dialog primitives when a new tone or layout is needed so the change remains consistent application-wide.
- Dialog colors communicate a documented semantic role; they are not selected independently for individual dialogs:
  - Blue header: normal information, progress, selection, or workflow dialog.
  - Red header and error indicator: blocking failure that requires acknowledgement.
  - Amber header and warning indicator: warning that is not itself a failure.
  - Blue flat button: primary non-destructive action or acknowledgement.
  - Orange flat button: destructive, irreversible, or explicitly high-risk confirmation.
  - Text button: form cancellation or secondary action.
  - Dark-orange flat button with white text: cancelling an active operation from its progress dialog.
- Use `APP_DIALOG_BUTTON_PROPS` for dialog buttons. Do not hardcode dialog button colors or variants at call sites.
- Color must not be the only indication of meaning: error and warning dialogs also use a tone indicator, while destructive confirmations use explicit action text.
- `ParcelSelectionDialogFrame` is the shared legacy shell for bulk parcel status changes and the scan-job Lookup parcel selector. Preserve its layout unless a user requests a change.

## Tooltips

- Always implement tooltips with Vuetify `v-tooltip`, directly or through a shared component that uses it. Do not use the HTML `title` attribute as a tooltip; preserve accessible labels and bind the Vuetify activator props.

## Table styling

- Reuse the shared table styles in `src/assets/main.css`, including the blue header rule, rather than duplicating table appearance in scoped component CSS.
- Wrap tables in `table-card`. Vuetify data tables use `interlaced-table`; plain HTML tables use `app-table-card`, `app-table-scroll`, `app-table`, and `interlaced-table` for the same card, compact rows, and alternating backgrounds.
- Use `app-table-actions` for actions in plain table cells. Keep only table-specific column widths and responsive layout rules in the component.
- In user-profile filter tables, keep the table inside the profile form. Place a label-styled heading and the create `ActionButton` in one header row, then span the table across the form width below it, as in `RestrictionScopeEditor`. Put the create action inside `header-actions-bar` and `header-actions header-actions-group`, with space above the table. Put row action buttons in the first table column, before filter data.

## Table pagination

- Use `src/components/PaginationFooter.vue` as the standard footer for new paginated lists and migrations of existing lists.
- Use the server-reported total for server-side tables and the filtered row count before pagination for client-side tables. Bind the footer to the list's existing page and page-size state.
- Preserve each list's page-size options, labels, and loading or operation locks when adopting the shared footer.
- Keep shared footer sizing in `PaginationFooter` and scope screen-specific footer rules to that screen. When changing footer layout, verify three-digit page-size values and narrow layouts in the browser.

## Single-page navigation

- Open internal application pages, including parcel history, in the current tab through Vue Router. Use the existing navigation helpers and preserve the caller's context. Do not use `window.open`, `target="_blank"`, or full-page reloads for internal routes.

## Parcel navigation context

- Every route that opens parcel editing must carry an explicit operation `mode`: `modePaperwork` for customs/paperwork workflows or `modeWarehouse` for warehouse workflows.
- A specialized caller such as a scan-job monitor, customs-report row list, or cross-register parcel search must also pass its current safe internal path as `returnUrl`.
- Build and consume parcel edit, adjacent-parcel, list, and return routes through the shared parcel navigation helpers; do not assemble these URLs independently at call sites.
- Preserve both `mode` and `returnUrl` when replacing the route for next or previous parcel navigation.
- Close, successful Save, read-only exit, and exhausted next/previous navigation must return to a valid internal `returnUrl` when present; otherwise return to the register parcel list in the normalized operation mode and restore the selected parcel.
- Invalid modes fall back to `modePaperwork`. Ignore external, protocol-relative, or otherwise unsafe return URLs and use the mode-correct parcel-list fallback.
- Do not use browser-history navigation for parcel workflow returns. Failed parcel submissions must remain on the editor and must not navigate.

## Testing requirements

- Vue's `<Suspense> is an experimental feature and its API will likely change.` notice is the only acceptable warning in test output. Keep it visible and fix the source of every other warning.
- Maintain at least 95% patch coverage for all new or modified code, measured against the target branch.
- Add a rejection-path test whenever an asynchronous operation is added or changed.
- Verify both propagation and visible presentation, not merely that an alert-store mock was called.
- Test that failed forms do not navigate and that retries execute the intended operation.
- Check for duplicate reporting across stores, helpers, components, and global handlers.

## Verification checklist

Before handing off a change:

1. Run the directly affected tests.
2. Run `npm run lint` (check-only; use `npm run lint:fix` only intentionally).
3. Run `npm test` and `npm run coverage` when the change affects shared behavior.
4. Run `npm run build`.
5. Search for prohibited patterns:
   - `rg -n "\\.catch\\(\\(\\) => \\{\\}\\)|catch \\([^)]*\\) \\{\\s*\\}" src`
   - `rg -n 'v-if="alert|\{\{\s*alert\\.message' src --glob '*.vue' --glob '!PageAlertRegion.vue'`
6. Confirm each affected page has exactly one `PageAlertRegion` after its header rule.
7. Confirm visible validation errors do not shrink, hide, or displace their associated controls.

