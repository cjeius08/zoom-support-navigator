import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  loadFeedback,
  loadTeam,
  loadUsage,
  loadReadinessReport,
  loadStorageGuardrail,
  runAdminAction,
  updateFeedbackStatus,
  setFeedbackDeleted,
} from "../../lib/adminApi";
import { avatarUrl } from "../profile/avatarCatalog";
import {
  buildUsageReport,
  dateRangeForPeriod,
  formatActiveDuration,
} from "../analytics/usageSummary";
import { useDialogFocus } from "../../lib/useDialogFocus";
import { CallNotesReport } from "./CallNotesReport";
import { FeedbackFiles, PrivateConversation } from "../feedback/PrivateConversation";
import { currentFeedbackUser } from "../../lib/privateFeedbackApi";
import "../feedback/privateFeedback.css";
import "./organizedFeedback.css";

function useData(loader, refreshKey = 0) {
  const [state, setState] = useState({ loading: true, data: null, error: "" });
  useEffect(() => {
    let live = true;
    setState((current) => ({ ...current, loading: true, error: "" }));
    loader()
      .then((data) => live && setState({ loading: false, data, error: "" }))
      .catch(
        (error) =>
          live &&
          setState({ loading: false, data: null, error: error.message }),
      );
    return () => {
      live = false;
    };
  }, [loader, refreshKey]);
  return state;
}
function State({ state, children }) {
  if (state.loading) return <p>Loading secure data…</p>;
  if (state.error) return <p role="alert">{state.error}</p>;
  return children(state.data);
}


function formatStorageMb(bytes = 0) {
  return (Number(bytes || 0) / (1024 * 1024)).toFixed(1);
}

function StorageGuardrailCard({ state }) {
  if (state.loading) {
    return <section className="storage-guardrail-card safe" aria-label="Database storage guardrail">
      <strong>Database storage</strong>
      <span>Checking current usage…</span>
    </section>;
  }

  if (state.error || !state.data) {
    return <section className="storage-guardrail-card warning" role="status">
      <strong>Database storage check unavailable</strong>
      <span>{state.error || "Could not read the latest storage status."}</span>
    </section>;
  }

  const used = Number(state.data.database_bytes || 0);
  const limit = Number(state.data.limit_bytes || 524288000);
  const percent = limit ? Math.min(100, (used / limit) * 100) : 0;
  const status = state.data.status || "safe";
  const copy = {
    safe: "Safe. No action needed.",
    warning: "Warning: storage has reached 350 MB. Review growth before it becomes critical.",
    critical: "Critical: storage has reached 425 MB. Plan cleanup now.",
    urgent: "Urgent: storage has reached 475 MB. Reduce database size before the Free-plan limit.",
    limit_reached: "Limit reached: the Free project may enter read-only mode until database size is reduced.",
  }[status];

  return <section className={`storage-guardrail-card ${status}`} aria-label="Database storage guardrail" role={status === "safe" ? undefined : "alert"}>
    <div className="storage-guardrail-heading">
      <div>
        <p className="eyebrow">Free-plan guardrail</p>
        <strong>{formatStorageMb(used)} MB / {formatStorageMb(limit)} MB</strong>
      </div>
      <span className="storage-guardrail-status">{status.replace("_", " ")}</span>
    </div>
    <div className="storage-guardrail-meter" aria-label={`Database storage ${percent.toFixed(1)}% used`}>
      <span style={{ width: `${percent}%` }} />
    </div>
    <p>{copy}</p>
    <small>Last checked: {new Date(state.data.checked_at).toLocaleString()} · refreshed hourly</small>
  </section>;
}

function workspaceRoleLabel(person) {
  if (person?.role === "creator_admin") return "Admin";
  return person?.workspace_role === "lead" ? "Lead" : "Member";
}

function readinessAttemptSummary(attempts = [], maxAttempts = 3) {
  const ordered = [...attempts].sort(
    (a, b) => Number(a.attemptNumber || 0) - Number(b.attemptNumber || 0),
  );
  const submitted = ordered.filter((attempt) => attempt.status === "submitted");
  const first = submitted[0] || null;
  const latest = submitted[submitted.length - 1] || null;
  const inProgress = ordered.some((attempt) => attempt.status === "active");

  return {
    firstScore: first ? `${first.score}/${first.totalQuestions}` : "—",
    latestScore: latest ? `${latest.score}/${latest.totalQuestions}` : "—",
    attemptsUsed: `${ordered.length}/${maxAttempts}`,
    status: inProgress ? "In progress" : submitted.length ? "Completed" : "Not started",
  };
}

export function AdminHome({ onNavigate, avatars = [] }) {
  const storageLoader = useCallback(() => loadStorageGuardrail(), []);
  const teamLoader = useCallback(() => loadTeam(), []);
  const storageState = useData(storageLoader);
  const teamState = useData(teamLoader);

  return (
    <section className="console-view">
      <p className="eyebrow">Admin workspace</p>
      <h1>Admin Home</h1>
      <p>
        Manage the real team, review privacy-safe usage, and respond to
        submitted feedback.
      </p>
      <StorageGuardrailCard state={storageState} />

      <section className="admin-account-overview" aria-labelledby="admin-existing-accounts-title">
        <div className="view-heading">
          <div>
            <p className="eyebrow">Account overview</p>
            <h2 id="admin-existing-accounts-title">Existing Accounts</h2>
            <p>Current workspace accounts are shown here. Use Team Management for account changes and invites.</p>
          </div>
          <button className="primary-action" onClick={() => onNavigate("team")}>
            Manage Team
          </button>
        </div>
        <State state={teamState}>{team => {
          const existingAccounts = (team || []).filter(person => !person.pending);
          if (!existingAccounts.length) {
            return <p role="status">No existing accounts are visible. Open Team Management or refresh the page to retry.</p>;
          }
          return <div className="team-list admin-home-team-list">
            {existingAccounts.map(person => (
              <article key={person.id}>
                {avatarUrl(person.avatar_id, avatars) ? (
                  <img src={avatarUrl(person.avatar_id, avatars)} alt="" />
                ) : (
                  <span className="avatar-fallback">{person.initials}</span>
                )}
                <div>
                  <strong>{person.username}</strong>
                  <small>{person.initials} · {workspaceRoleLabel(person)}</small>
                </div>
                <span className={`presence-badge ${person.presence || "offline"}`}>
                  {person.presence || "offline"}
                </span>
                <span className={`status-badge ${person.status}`}>
                  {person.status}
                </span>
              </article>
            ))}
          </div>;
        }}</State>
      </section>

      <div className="admin-shortcuts">
        <button onClick={() => onNavigate("team")}>
          <strong>Team Management</strong>
          <span>Accounts, invites and access →</span>
        </button>
        <button onClick={() => onNavigate("usage")}>
          <strong>Usage Analytics</strong>
          <span>Real Console activity →</span>
        </button>
        <button onClick={() => onNavigate("feedback_queue")}>
          <strong>Feedback Queue</strong>
          <span>User reports and context →</span>
        </button>
        <button onClick={() => onNavigate("saved_notes")}>
          <strong>Saved Notes & Follow-Ups</strong>
          <span>Protected call notes and follow-up queue →</span>
        </button>
        <button onClick={() => onNavigate("avatar_library")}>
          <strong>Avatar Library</strong>
          <span>Add or remove profile avatars →</span>
        </button>
      </div>
    </section>
  );
}

function TeamDialog({ person, onClose, onAction, busy }) {
  const [mode, setMode] = useState("");
  const dialogRef = useRef(null);
  useDialogFocus(dialogRef, true, onClose);
  const submit = (event, payload) => {
    event.preventDefault();
    if (busy) return;
    onAction(payload);
  };
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="profile-panel admin-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="manage-title"
      >
        <h2 id="manage-title">Manage {person.username || person.initials}</h2>
        {!mode && (
          <div className="admin-actions">
            <button onClick={() => setMode("username")}>Edit Username</button>
            <button onClick={() => setMode("initials")}>Edit Initials</button>
            <button onClick={() => setMode("role")}>Edit Role</button>
            <button onClick={() => setMode("password")}>Reset Password</button>
            {person.status === "active" ? (
              <button onClick={() => setMode("deactivate")}>
                Deactivate Account
              </button>
            ) : (
              <button onClick={() => setMode("reactivate")}>
                Reactivate Account
              </button>
            )}
            <button className="danger-action" onClick={() => setMode("delete")}>
              Permanently Delete
            </button>
          </div>
        )}
        {mode === "username" && (
          <form
            onSubmit={(event) =>
              submit(event, {
                action: "rename_username",
                user_id: person.id,
                username: String(
                  new FormData(event.currentTarget).get("username"),
                ),
              })
            }
          >
            <label>
              Username
              <input
                name="username"
                defaultValue={person.username}
                pattern="[a-z0-9_]{3,}"
                required
              />
            </label>
            <div className="dialog-actions">
              <button type="button" onClick={() => setMode("")}>
                Cancel
              </button>
              <button disabled={busy}>{busy ? "Processing…" : "Save Username"}</button>
            </div>
          </form>
        )}
        {mode === "initials" && (
          <form
            onSubmit={(event) =>
              submit(event, {
                action: "rename_initials",
                user_id: person.id,
                initials: String(
                  new FormData(event.currentTarget).get("initials"),
                ).toUpperCase(),
              })
            }
          >
            <label>
              Initials
              <input
                name="initials"
                defaultValue={person.initials}
                pattern="[A-Z]{2,3}"
                minLength="2"
                maxLength="3"
                onChange={(event) => {
                  event.currentTarget.value =
                    event.currentTarget.value.toUpperCase();
                }}
                required
              />
            </label>
            <div className="dialog-actions">
              <button type="button" onClick={() => setMode("")}>
                Cancel
              </button>
              <button disabled={busy}>{busy ? "Processing…" : "Save Initials"}</button>
            </div>
          </form>
        )}
        {mode === "role" && (
          <form
            onSubmit={(event) =>
              submit(event, {
                action: "set_workspace_role",
                user_id: person.id,
                workspace_role: String(
                  new FormData(event.currentTarget).get("workspace_role"),
                ),
              })
            }
          >
            <label>
              Role
              <select
                name="workspace_role"
                defaultValue={person.workspace_role === "lead" ? "lead" : "member"}
                required
              >
                <option value="member">Member</option>
                <option value="lead">Lead</option>
              </select>
            </label>
            <p>
              Member and Lead currently have the same workspace permissions.
              Lead is a title only for now.
            </p>
            <div className="dialog-actions">
              <button type="button" onClick={() => setMode("")}>
                Cancel
              </button>
              <button disabled={busy}>{busy ? "Processing…" : "Save Role"}</button>
            </div>
          </form>
        )}
        {mode === "password" && (
          <form
            onSubmit={(event) =>
              submit(event, {
                action: "reset_password",
                user_id: person.id,
                temporary_password: String(
                  new FormData(event.currentTarget).get("password"),
                ),
              })
            }
          >
            <label>
              Temporary password
              <input
                name="password"
                type="password"
                minLength="8"
                autoComplete="new-password"
                required
              />
            </label>
            <p>The user must change this password at next sign-in.</p>
            <div className="dialog-actions">
              <button type="button" onClick={() => setMode("")}>
                Cancel
              </button>
              <button disabled={busy}>{busy ? "Processing…" : "Reset Password"}</button>
            </div>
          </form>
        )}
        {mode === "deactivate" && (
          <div>
            <p>
              Deactivate this account? Protected access is blocked and history
              remains.
            </p>
            <div className="dialog-actions">
              <button onClick={() => setMode("")}>Cancel</button>
              <button
                className="danger-action"
                disabled={busy}
                onClick={() => !busy && onAction({ action: "deactivate", user_id: person.id })}
              >
                {busy ? "Processing…" : "Confirm Deactivate"}
              </button>
            </div>
          </div>
        )}
        {mode === "reactivate" && (
          <div>
            <p>
              Reactivate this account? Its existing identity and password remain
              in place.
            </p>
            <div className="dialog-actions">
              <button onClick={() => setMode("")}>Cancel</button>
              <button
                disabled={busy}
                onClick={() => !busy && onAction({ action: "reactivate", user_id: person.id })}
              >
                {busy ? "Processing…" : "Confirm Reactivate"}
              </button>
            </div>
          </div>
        )}
        {mode === "delete" && (
          <form
            onSubmit={(event) =>
              submit(event, {
                action: "delete_permanently",
                user_id: person.id,
                confirmation: String(
                  new FormData(event.currentTarget).get("confirmation"),
                ),
              })
            }
          >
            <p>
              This permanently deletes the account and its linked history. It
              cannot be undone.
            </p>
            <label>
              Confirm username or initials
              <input name="confirmation" required />
            </label>
            <div className="dialog-actions">
              <button type="button" onClick={() => setMode("")}>
                Cancel
              </button>
              <button className="danger-action" disabled={busy}>{busy ? "Processing…" : "Permanently Delete"}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export function TeamManagement({ avatars = [] }) {
  const [team, setTeam] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteCopyStatus, setInviteCopyStatus] = useState("");
  const inviteCodeRef = useRef(null);
  const [inviteInitials, setInviteInitials] = useState("");
  const [inviteRole, setInviteRole] = useState("member");
  const [inviteSaving, setInviteSaving] = useState(false);
  const [actionSaving, setActionSaving] = useState(false);
  const inviteLockRef = useRef(false);
  const actionLockRef = useRef(false);
  const inviteDialogRef = useRef(null);
  function closeInvite() {
    if (inviteLockRef.current) return;
    setInviteOpen(false);
    setInviteCode("");
    setInviteError("");
    setInviteCopyStatus("");
  }
  useDialogFocus(inviteDialogRef, inviteOpen, closeInvite);
  useEffect(() => {
    if (inviteCode && inviteOpen) {
      inviteCodeRef.current?.focus({ preventScroll: true });
      inviteCodeRef.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [inviteCode, inviteOpen]);
  async function copyInviteCode() {
    if (!inviteCode) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(inviteCode);
      setInviteCopyStatus("Invite code copied.");
    } catch {
      setInviteCopyStatus("Automatic copy unavailable. Select the code and copy it manually.");
      inviteCodeRef.current?.focus();
    }
  }
  const refresh = async () => {
    setLoading(true);
    try {
      setTeam(await loadTeam());
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    refresh();
  }, []);
  const action = async (payload) => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    setActionSaving(true);
    setError("");
    try {
      await runAdminAction(payload);
      await refresh();
      setSelected(null);
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      actionLockRef.current = false;
      setActionSaving(false);
    }
  };
  const generateInvite = async (event) => {
    event.preventDefault();
    if (inviteLockRef.current || inviteCode) return;
    inviteLockRef.current = true;
    setInviteSaving(true);
    setInviteError("");
    setInviteCopyStatus("");
    const form = new FormData(event.currentTarget);
    const initials = String(form.get("initials") || "")
      .trim()
      .toUpperCase();
    const workspaceRole = String(form.get("workspace_role") || "member");
    try {
      const data = await runAdminAction({
        action: "generate_invite",
        initials,
        workspace_role: workspaceRole,
      });
      if (typeof data?.invite_code !== "string" || !data.invite_code.trim()) {
        throw new Error("No invite code was returned. Check the pending invite before regenerating.");
      }
      setInviteCode(data.invite_code);
      await refresh();
    } catch (actionError) {
      setInviteError(actionError.message || "Unable to generate an invite code.");
    } finally {
      inviteLockRef.current = false;
      setInviteSaving(false);
    }
  };
  return (
    <section className="console-view team-management">
      <div className="view-heading">
        <div>
          <p className="eyebrow">Admin only</p>
          <h1>Team Management</h1>
          <p>
            Manage accounts, pending invite slots, and secure lifecycle actions.
          </p>
        </div>
        <button
          className="primary-action"
          onClick={() => {
            setInviteOpen(true);
            setInviteCode("");
            setInviteError("");
            setInviteCopyStatus("");
            setInviteInitials("");
            setInviteRole("member");
          }}
        >
          Add Team Member
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {loading ? (
        <p>Loading secure data…</p>
      ) : (
        <div className="team-list">
          {team.map((person) => (
            <article key={person.id}>
              {avatarUrl(person.avatar_id, avatars) ? (
                <img src={avatarUrl(person.avatar_id, avatars)} alt="" />
              ) : (
                <span className="avatar-fallback">{person.initials}</span>
              )}
              <div>
                <strong>{person.username || "Pending invite"}</strong>
                <small>
                  {person.initials} ·{" "}
                  {person.pending
                    ? `Pending ${workspaceRoleLabel(person)}`
                    : workspaceRoleLabel(person)}
                </small>
              </div>
              <span
                className={`presence-badge ${person.presence || "offline"}`}
              >
                {person.presence || "offline"}
              </span>
              <span className={`status-badge ${person.status}`}>
                {person.status}
              </span>
              {person.role !== "creator_admin" && (
                <button
                  className="row-menu"
                  aria-label={person.pending ? `Regenerate invite for ${person.initials}` : `Manage ${person.username || person.initials}`}
                  onClick={() => {
                    if (person.pending) {
                      setInviteOpen(true);
                      setInviteCode("");
                      setInviteError("");
                      setInviteCopyStatus("");
                      setInviteInitials(person.initials);
                      setInviteRole(person.workspace_role === "lead" ? "lead" : "member");
                    } else setSelected(person);
                  }}
                >
                  {person.pending ? "Regenerate Invite" : "Actions"}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
      {inviteOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) =>
            event.target === event.currentTarget && !inviteCode && closeInvite()
          }
        >
          <form
            ref={inviteDialogRef}
            tabIndex={-1}
            className="profile-panel admin-dialog team-invite-dialog"
            onSubmit={generateInvite}
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-title"
          >
            <h2 id="invite-title">Generate Invite</h2>
            <fieldset className="invite-fields" disabled={inviteSaving || Boolean(inviteCode)}>
            <label>
              Initials
              <input
                name="initials"
                defaultValue={inviteInitials}
                autoComplete="off"
                pattern="[A-Z]{2,3}"
                minLength="2"
                maxLength="3"
                onChange={(event) => {
                  event.currentTarget.value =
                    event.currentTarget.value.toUpperCase();
                }}
                required
              />
            </label>
            <label>
              Role
              <select
                name="workspace_role"
                value={inviteRole}
                onChange={(event) => setInviteRole(event.target.value)}
                required
              >
                <option value="member">Member</option>
                <option value="lead">Lead</option>
              </select>
            </label>
            </fieldset>
            <p className="invite-help">
              Generating a new code revokes a prior unused invite for these initials.
              Select the correct workspace role before generating.
            </p>
            {inviteError && <p className="invite-error" role="alert">{inviteError}</p>}
            {inviteCode && (
              <div className="one-time-code invite-code-result" aria-labelledby="invite-code-label">
                <strong id="invite-code-label">Invite code — shown once</strong>
                <code ref={inviteCodeRef} tabIndex={0} aria-label="Generated invite code">{inviteCode}</code>
                <p>Copy or select this code before closing. Share it privately with the intended team member.</p>
                <button className="invite-copy-button" type="button" onClick={copyInviteCode}>
                  Copy Invite Code
                </button>
                <p className="invite-copy-status" role="status">{inviteCopyStatus}</p>
              </div>
            )}
            <div className="dialog-actions">
              <button type="button" disabled={inviteSaving} onClick={closeInvite}>
                Close
              </button>
              {!inviteCode && <button className="primary-action" disabled={inviteSaving}>{inviteSaving ? "Generating…" : "Generate Invite"}</button>}
            </div>
          </form>
        </div>
      )}
      {selected && (
        <TeamDialog
          person={selected}
          onClose={() => setSelected(null)}
          onAction={action}
          busy={actionSaving}
        />
      )}
    </section>
  );
}

const USAGE_PERIODS = [
  ["daily", "Daily"],
  ["weekly", "Weekly"],
  ["monthly", "Monthly"],
  ["quarterly", "Quarterly"],
  ["yearly", "Yearly"],
  ["custom", "Custom"],
];

export function UsageAnalytics({ onOpenSavedNotes = () => {} }) {
  const [section, setSection] = useState("overview");
  const [supportView, setSupportView] = useState("call_notes");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [period, setPeriod] = useState("daily");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [memberId, setMemberId] = useState("");
  const [routeId, setRouteId] = useState("");
  const [featureId, setFeatureId] = useState("");
  const range = useMemo(
    () => dateRangeForPeriod(period, { customStart, customEnd }),
    [customEnd, customStart, period],
  );
  const rangeReady = Boolean(range.start && range.end);
  const loader = useCallback(
    () => rangeReady
      ? loadUsage(range)
      : Promise.resolve({ profiles: [], events: [], sessions: [], presence: [], loadedAt: null }),
    [range, rangeReady],
  );
  const state = useData(loader, refreshVersion);
  const readinessLoader = useCallback(() => loadReadinessReport(), []);
  const readinessState = useData(readinessLoader, refreshVersion);
  const customRangeError = period === "custom" && customStart && customEnd && customStart > customEnd;

  function resetUsageFilters() {
    setPeriod("daily");
    setCustomStart("");
    setCustomEnd("");
    setMemberId("");
    setRouteId("");
    setFeatureId("");
  }

  function formatTimestamp(value) {
    if (!value) return "—";
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed.toLocaleString() : "—";
  }

  function humanize(value) {
    return String(value || "").replaceAll("_", " ");
  }

  const activeFilterCount = [memberId, routeId, featureId].filter(Boolean).length;

  return (
    <section className="console-view usage-analytics">
      <div className="view-heading usage-analytics-heading">
        <div>
          <p className="eyebrow">Admin only · Privacy-safe metadata</p>
          <h1>Usage Analytics</h1>
          <p>
            Detailed reporting, separated into focused views so you can find the answer you need without scrolling through every report.
          </p>
        </div>
        <button type="button" className="usage-refresh-button" onClick={() => setRefreshVersion((value) => value + 1)}>
          Refresh now
        </button>
      </div>

      <nav className="usage-section-tabs" aria-label="Usage Analytics sections">
        {[
          ["overview", "Overview", "Key totals and trend"],
          ["breakdown", "Team & Tools", "Members, pages, features"],
          ["activity", "Activity", "Recent recorded actions"],
          ["presence", "Live Presence", "Current online state"],
          ["support", "Support Reports", "Call notes and readiness"],
          ["quality", "Data Quality", "Metric definitions and integrity"],
        ].map(([id, label, description]) => (
          <button
            type="button"
            key={id}
            className={section === id ? "active" : ""}
            aria-current={section === id ? "page" : undefined}
            onClick={() => setSection(id)}
          >
            <strong>{label}</strong>
            <small>{description}</small>
          </button>
        ))}
      </nav>

      <div className="usage-controls-bar">
        <div className="usage-period-controls" role="group" aria-label="Usage date range">
        {USAGE_PERIODS.map(([id, label]) => (
          <button
            type="button"
            className={period === id ? "active" : ""}
            aria-pressed={period === id}
            key={id}
            onClick={() => setPeriod(id)}
          >
            {label}
          </button>
        ))}
        </div>
        <button
          type="button"
          className={"usage-filter-toggle" + (filtersOpen ? " active" : "")}
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((value) => !value)}
        >
          Filters{activeFilterCount ? " · " + activeFilterCount : ""}
        </button>
      </div>

      {period === "custom" && (
        <div className="usage-custom-range">
          <label>
            Start date
            <input
              type="date"
              value={customStart}
              max={customEnd || undefined}
              onChange={(event) => setCustomStart(event.target.value)}
            />
          </label>
          <label>
            End date
            <input
              type="date"
              value={customEnd}
              min={customStart || undefined}
              onChange={(event) => setCustomEnd(event.target.value)}
            />
          </label>
        </div>
      )}

      {filtersOpen && <div className="usage-filter-panel" aria-label="Usage report filters">
        <div className="usage-filter-grid">
          <label>
            Team member
            <select aria-label="Filter by team member" value={memberId} onChange={(event) => setMemberId(event.target.value)}>
              <option value="">All team members</option>
              {state.data?.profiles?.map((person) => (
                <option key={person.id} value={person.id}>{person.username || person.initials || "Unknown user"}</option>
              ))}
            </select>
          </label>
          <label>
            Page or section
            <select aria-label="Filter by page or section" value={routeId} onChange={(event) => setRouteId(event.target.value)}>
              <option value="">All pages and sections</option>
              {[...new Set((state.data?.events || []).map((event) => event.route_id).filter(Boolean))]
                .sort()
                .map((route) => <option key={route} value={route}>{humanize(route)}</option>)}
            </select>
          </label>
          <label>
            Feature or tool
            <select aria-label="Filter by feature or tool" value={featureId} onChange={(event) => setFeatureId(event.target.value)}>
              <option value="">All features and tools</option>
              {[...new Set((state.data?.events || [])
                .filter((event) => event.event_type !== "route_view" && event.event_type !== "navigation")
                .map((event) => event.tool_id ? `tool:${event.tool_id}` : `event:${event.event_type}`))]
                .sort()
                .map((feature) => (
                  <option key={feature} value={feature}>
                    {humanize(feature.startsWith("tool:") ? feature.slice(5) : feature.slice(6))}
                  </option>
                ))}
            </select>
          </label>
          <button type="button" className="usage-reset-button" onClick={resetUsageFilters}>Reset filters</button>
        </div>
        {rangeReady && (
          <p className="usage-range-note">
            Dates use your browser’s local timezone. End dates include the full selected day.
          </p>
        )}
      </div>}

      {customRangeError && (
        <p className="usage-validation-message" role="alert">The end date must be on or after the start date.</p>
      )}
      {period === "custom" && !customRangeError && !rangeReady && (
        <p className="usage-validation-message" role="status">Choose both a start date and an end date to load a custom report.</p>
      )}

      {rangeReady && section !== "support" && (
        <State state={state}>
          {(data) => {
            const report = buildUsageReport({
              ...data,
              start: range.start,
              end: range.end,
              period,
              memberId,
              routeId,
              featureId,
            });
            const maxBucketCount = Math.max(1, ...report.activityBuckets.map((bucket) => bucket.count));
            const topMember = [...report.users].sort(
              (a, b) => (b.pageViews + b.featureUsage) - (a.pageViews + a.featureUsage),
            )[0] || null;
            const topPage = report.byPage[0] || null;
            const topFeature = report.byFeature[0] || null;

            return (
              <>
                {section === "overview" && <>
                <div className="real-summary usage-summary" aria-label="Usage summary">
                  <div aria-label={`Total Users: ${report.totalUsers}`}>
                    <strong>{report.totalUsers}</strong>
                    <span>Team Members</span>
                  </div>
                  <div aria-label={`Sessions: ${report.sessionCount}`}>
                    <strong>{report.sessionCount}</strong>
                    <span>Sessions</span>
                  </div>
                  <div aria-label={`Page Views: ${report.pageViews}`}>
                    <strong>{report.pageViews}</strong>
                    <span>Page Views</span>
                  </div>
                  <div aria-label={`Feature Actions: ${report.featureUsage}`}>
                    <strong>{report.featureUsage}</strong>
                    <span>Feature Actions</span>
                  </div>
                  <div aria-label={`Active Time: ${formatActiveDuration(report.activeSeconds)}`}>
                    <strong>{formatActiveDuration(report.activeSeconds)}</strong>
                    <span>Recorded Active Time</span>
                  </div>
                  <div aria-label={`Most Recent Event: ${formatTimestamp(report.latestEventAt)}`}>
                    <strong className="usage-summary-time">{formatTimestamp(report.latestEventAt)}</strong>
                    <span>Most Recent Event</span>
                  </div>
                </div>

                <div className="usage-overview-highlights" aria-label="Usage highlights">
                  <div><span>Most active member</span><strong>{topMember ? (topMember.username || topMember.initials || "Unknown user") : "—"}</strong><small>{topMember ? (topMember.pageViews + topMember.featureUsage) + " recorded actions" : "No activity yet"}</small></div>
                  <div><span>Most viewed page</span><strong>{topPage ? humanize(topPage.id) : "—"}</strong><small>{topPage ? topPage.count + " page views" : "No page views yet"}</small></div>
                  <div><span>Most used feature</span><strong>{topFeature ? humanize(topFeature.id) : "—"}</strong><small>{topFeature ? topFeature.count + " uses" : "No feature actions yet"}</small></div>
                </div>

                <section className="usage-report-panel usage-trend-panel" aria-labelledby="usage-trend-title">
                  <div className="usage-report-heading">
                    <div>
                      <p className="eyebrow">Historical usage</p>
                      <h2 id="usage-trend-title">Usage over time</h2>
                      <p>Each bar counts stored usage events that match the selected filters.</p>
                    </div>
                  </div>
                  {report.eventCount > 0 && report.activityBuckets.length ? (
                    <div className="usage-chart-scroll">
                      <div className="usage-chart" role="list" aria-label="Usage events over time">
                        {report.activityBuckets.map((bucket) => (
                          <div className="usage-chart-column" role="listitem" key={bucket.id} aria-label={`${bucket.label}: ${bucket.count} events`}>
                            <strong>{bucket.count}</strong>
                            <div className="usage-chart-bar-track">
                              <span
                                className="usage-chart-bar"
                                style={{ height: bucket.count ? `${Math.max(4, (bucket.count / maxBucketCount) * 100)}%` : "0%" }}
                              />
                            </div>
                            <small>{bucket.label}</small>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="usage-empty-state">No usage events match this date range and filter set.</p>
                  )}
                </section>
                </>}

                {section === "breakdown" && <div className="usage-detail-grid">
                  <section className="usage-report-panel" aria-labelledby="usage-members-title">
                    <h2 id="usage-members-title">Usage by team member</h2>
                    {report.users.length ? (
                      <div className="usage-table-wrap" tabIndex={0} role="region" aria-label="Scrollable report table">
                        <table className="usage-table">
                          <caption className="sr-only">Usage totals by team member</caption>
                          <thead><tr><th scope="col">Member</th><th scope="col">Role</th><th scope="col">Active time</th><th scope="col">Sessions</th><th scope="col">Page views</th><th scope="col">Feature actions</th></tr></thead>
                          <tbody>{report.users.map((user) => (
                            <tr key={user.id}>
                              <th scope="row">{user.username || user.initials || "Unknown user"}</th>
                              <td>{workspaceRoleLabel(user)}</td>
                              <td>{formatActiveDuration(user.activeSeconds)}</td>
                              <td>{user.sessions}</td>
                              <td>{user.pageViews}</td>
                              <td>{user.featureUsage}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="usage-empty-state">No team members match the selected filters.</p>
                    )}
                  </section>

                  <section className="usage-report-panel" aria-labelledby="usage-pages-title">
                    <h2 id="usage-pages-title">Usage by page or section</h2>
                    {report.byPage.length ? (
                      <div className="usage-table-wrap" tabIndex={0} role="region" aria-label="Scrollable report table">
                        <table className="usage-table">
                          <caption className="sr-only">Recorded page views by page or section</caption>
                          <thead><tr><th scope="col">Page or section</th><th scope="col">Page views</th></tr></thead>
                          <tbody>{report.byPage.map((item) => (
                            <tr key={item.id}><th scope="row">{humanize(item.id)}</th><td>{item.count}</td></tr>
                          ))}</tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="usage-empty-state">No page views match the selected filters.</p>
                    )}
                  </section>

                  <section className="usage-report-panel" aria-labelledby="usage-features-title">
                    <h2 id="usage-features-title">Usage by feature or tool</h2>
                    {report.byFeature.length ? (
                      <div className="usage-table-wrap" tabIndex={0} role="region" aria-label="Scrollable report table">
                        <table className="usage-table">
                          <caption className="sr-only">Feature actions by tool or event type</caption>
                          <thead><tr><th scope="col">Feature or action</th><th scope="col">Uses</th></tr></thead>
                          <tbody>{report.byFeature.map((item) => (
                            <tr key={item.id}><th scope="row">{humanize(item.id)}</th><td>{item.count}</td></tr>
                          ))}</tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="usage-empty-state">No feature actions match the selected filters.</p>
                    )}
                  </section>

                </div>}

                {section === "activity" && <section className="usage-report-panel usage-recent-activity" aria-labelledby="usage-activity-title">
                    <h2 id="usage-activity-title">Recent activity</h2>
                    {report.recentActivity.length ? (
                      <div className="usage-table-wrap" tabIndex={0} role="region" aria-label="Scrollable report table">
                        <table className="usage-table">
                          <caption className="sr-only">Recent recorded activity</caption>
                          <thead><tr><th scope="col">Time</th><th scope="col">Member</th><th scope="col">Action</th><th scope="col">Page or section</th><th scope="col">Feature or tool</th></tr></thead>
                          <tbody>{report.recentActivity.map((event, index) => (
                            <tr key={`${event.session_id || "no-session"}-${event.created_at}-${index}`}>
                              <td>{formatTimestamp(event.created_at)}</td>
                              <td>{event.userLabel} · {event.userRole}</td>
                              <td>{event.actionLabel}</td>
                              <td>{humanize(event.route_id) || "—"}</td>
                              <td>{humanize(event.featureLabel) || "—"}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="usage-empty-state">No activity matches the selected filters.</p>
                    )}
                  </section>}

                {section === "presence" && <section className="usage-report-panel usage-presence-panel" aria-labelledby="usage-presence-title">
                  <div className="usage-report-heading">
                    <div>
                      <p className="eyebrow">Live status · not historical usage</p>
                      <h2 id="usage-presence-title">User presence now</h2>
                      <p>Presence uses the latest heartbeat and interaction. Date filters do not change live state.</p>
                    </div>
                  </div>
                  <div className="usage-presence-summary">
                    <div aria-label={`Active Now: ${report.presenceCounts.active}`}><strong>{report.presenceCounts.active}</strong><span>Active now</span></div>
                    <div aria-label={`Idle: ${report.presenceCounts.idle}`}><strong>{report.presenceCounts.idle}</strong><span>Idle</span></div>
                    <div aria-label={`Offline: ${report.presenceCounts.offline}`}><strong>{report.presenceCounts.offline}</strong><span>Offline</span></div>
                  </div>
                  {report.users.length ? (
                    <div className="usage-table-wrap" tabIndex={0} role="region" aria-label="Scrollable report table">
                      <table className="usage-table">
                        <caption className="sr-only">Current user presence</caption>
                        <thead><tr><th scope="col">Member</th><th scope="col">Role</th><th scope="col">Presence</th><th scope="col">Last interaction</th></tr></thead>
                        <tbody>{report.users.map((user) => (
                          <tr key={user.id}>
                            <th scope="row">{user.username || user.initials || "Unknown user"}</th>
                            <td>{workspaceRoleLabel(user)}</td>
                            <td><span className={`presence-badge ${user.presence}`}>{user.presence}</span></td>
                            <td>{formatTimestamp(user.presenceLastInteraction)}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="usage-empty-state">No team members match the selected filters.</p>
                  )}
                </section>}

                {section === "quality" && <div className="usage-data-integrity" role="note">
                  <strong>Data and metric definitions</strong>
                  <ul>
                    <li>Page views count `route_view` events. Feature actions count stored feature events; navigation events are reported separately in Recent activity.</li>
                    <li>Sessions count records overlapping the selected dates. Recorded active time includes the full stored duration of those sessions because active seconds are not split by date.</li>
                    <li>Database read completed at {formatTimestamp(data.loadedAt)}. Event-write failures are not stored, so write-delivery completeness cannot be confirmed from these records.</li>
                    <li>In this report range, {report.unmatchedEventCount} event(s) have no matching session row and {report.unendedSessionCount} overlapping session(s) have no recorded end. An open session uses its last interaction only to estimate range overlap; no historical records are rewritten.</li>
                    <li>Analytics contains approved identifiers and timestamps only. Call Documentation and Readiness reports below use separate protected data.</li>
                  </ul>
                </div>}
              </>
            );
          }}
        </State>
      )}

      {section === "support" && <>
        <div className="usage-support-switch" role="tablist" aria-label="Support report type">
          <button
            type="button"
            role="tab"
            aria-selected={supportView === "call_notes"}
            className={supportView === "call_notes" ? "active" : ""}
            onClick={() => setSupportView("call_notes")}
          >
            <strong>Call Documentation</strong>
            <small>Saved call notes and activity</small>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={supportView === "readiness"}
            className={supportView === "readiness" ? "active" : ""}
            onClick={() => setSupportView("readiness")}
          >
            <strong>Readiness Lab</strong>
            <small>Attempt history and incorrect answers</small>
          </button>
        </div>

        {supportView === "call_notes" && rangeReady && <CallNotesReport range={range} onOpenNotes={onOpenSavedNotes} />}

        {supportView === "readiness" && <section className="readiness-admin-report" aria-labelledby="readiness-report-title">
        <div className="view-heading">
          <div>
            <p className="eyebrow">Readiness validation</p>
            <h2 id="readiness-report-title">Readiness Lab Report</h2>
            <p>
              Attempt history is kept separately from usage activity. Attempt 1,
              Attempt 2, and Attempt 3 remain visible with their scores and
              incorrect answers.
            </p>
          </div>
        </div>

        <State state={readinessState}>
          {(report) => (
            <div className="readiness-report-parts">
              {(report?.parts || []).map((part) => (
                <section className="readiness-report-part" key={part.id} aria-labelledby={`readiness-report-${part.id}`}>
                  <div className="readiness-report-part-heading">
                    <span>Part {part.number}</span>
                    <h3 id={`readiness-report-${part.id}`}>{part.title}</h3>
                  </div>
                  <div className="usage-user-list" aria-label={`${part.title} attempts by user`}>
                    {(part.users || []).map((user) => {
                      const summary = readinessAttemptSummary(user.attempts, part.maxAttempts || 3);
                      return (
                        <article className="usage-user-row readiness-report-user" key={`${part.id}-${user.id}`}>
                          <div className="usage-user-identity">
                            <strong>{user.username || user.initials}</strong>
                            <small>
                              {user.initials} · {workspaceRoleLabel(user)}
                            </small>
                          </div>

                          <div className="readiness-report-content">
                            <dl
                              className="readiness-summary-grid"
                              aria-label={`${user.username || user.initials} ${part.title} summary`}
                            >
                              <div><dt>First score</dt><dd>{summary.firstScore}</dd></div>
                              <div><dt>Latest score</dt><dd>{summary.latestScore}</dd></div>
                              <div><dt>Attempts used</dt><dd>{summary.attemptsUsed}</dd></div>
                              <div>
                                <dt>Status</dt>
                                <dd className={`readiness-summary-status ${summary.status.toLowerCase().replaceAll(" ", "-")}`}>
                                  {summary.status}
                                </dd>
                              </div>
                            </dl>

                            {user.attempts?.length ? (
                              <div className="readiness-report-attempts">
                                {user.attempts.map((attempt) => (
                                  <details key={attempt.id} open={attempt.status === "active"}>
                                    <summary>
                                      <strong>Attempt {attempt.attemptNumber}</strong>
                                      <span>
                                        {attempt.status === "submitted"
                                          ? `Score ${attempt.score}/${attempt.totalQuestions}`
                                          : `${attempt.checkedCount}/${attempt.totalQuestions} checked · In progress`}
                                      </span>
                                    </summary>
                                    <dl>
                                      <div>
                                        <dt>Status</dt>
                                        <dd>{attempt.status === "submitted" ? "Submitted" : "In progress"}</dd>
                                      </div>
                                      <div>
                                        <dt>Started</dt>
                                        <dd>{attempt.startedAt ? new Date(attempt.startedAt).toLocaleString() : "—"}</dd>
                                      </div>
                                      <div>
                                        <dt>Submitted</dt>
                                        <dd>{attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleString() : "—"}</dd>
                                      </div>
                                    </dl>

                                    <div className="readiness-report-misses">
                                      <strong>Incorrect answers</strong>
                                      {attempt.incorrectAnswers?.length ? (
                                        <ol>
                                          {attempt.incorrectAnswers.map((miss) => (
                                            <li key={`${attempt.id}-${miss.questionId}`}>
                                              <p>{miss.prompt}</p>
                                              <small><b>Selected:</b> {miss.selectedAnswer || miss.selectedOptionId}</small>
                                              <small><b>Correct:</b> {miss.correctAnswer || miss.correctOptionId}</small>
                                            </li>
                                          ))}
                                        </ol>
                                      ) : (
                                        <small>
                                          {attempt.status === "submitted"
                                            ? "No incorrect answers recorded."
                                            : "Incorrect answers will appear here as this attempt is checked."}
                                        </small>
                                      )}
                                    </div>
                                  </details>
                                ))}
                              </div>
                            ) : (
                              <p className="readiness-no-attempts">No attempts yet for this part.</p>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </State>
      </section>}
      </>}
    </section>
  );
}

const FEEDBACK_STATUSES = ["new", "reviewing", "planned", "resolved", "closed", "dismissed"];


export function FeedbackQueue({ onOpenPage, initialTarget = null }) {
  const [selectedId, setSelectedId] = useState(initialTarget?.feedback_id || "");
  const [mode, setMode] = useState(initialTarget && !initialTarget.feedback_id ? "direct" : "reports");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [type, setType] = useState("all");
  const [sort, setSort] = useState("newest");
  const [memberQuery, setMemberQuery] = useState("");
  const [directRecipient, setDirectRecipient] = useState(initialTarget && !initialTarget.feedback_id ? initialTarget.conversation_user_id : "");
  const [replyId, setReplyId] = useState(initialTarget?.kind === "feedback_reply" ? initialTarget.feedback_id : "");
  const [adminId, setAdminId] = useState("");
  const [messageError, setMessageError] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [updatingId, setUpdatingId] = useState("");
  const [actionError, setActionError] = useState("");
  const [queueMinimized, setQueueMinimized] = useState(false);
  const [mobileDetail, setMobileDetail] = useState(!!initialTarget);
  const [trash, setTrash] = useState(false);
  useEffect(() => {
    if (!initialTarget || (initialTarget.feedback_id && initialTarget.kind !== "feedback_reply")) return undefined;
    let active = true;
    currentFeedbackUser().then(id => { if(active) setAdminId(id); }).catch(error => { if(active) setMessageError(error.message || "Could not open private messaging."); });
    return () => { active = false; };
  }, [initialTarget]);
  const queueScrollPosition = useRef(0);
  const loader = useCallback(() => loadFeedback(), []);
  const teamLoader = useCallback(() => loadTeam(), []);
  const state = useData(loader, refreshVersion);
  const teamState = useData(teamLoader);
  const profilesById = useMemo(() => new Map((teamState.data || []).filter(person => person.id).map(person => [person.id, person])), [teamState.data]);
  const allItems = state.data || [];
  const items = allItems.filter(item => !!item.deleted_at === trash);
  const selected = items.find(item => item.id === selectedId);
  const activeStatuses = ["new", "reviewing", "planned"];
  const types = [...new Set(items.map(item => item.type).filter(Boolean))].sort();
  const displayLabel = value => String(value || "feedback").replaceAll("_", " ");
  const dateLabel = value => value ? new Date(value).toLocaleString() : "Time unavailable";
  const nameOf = item => {
    const person = profilesById.get(item.reporter_user_id);
    return person?.username || person?.initials || (teamState.loading ? "Loading submitter…" : "Unknown submitter");
  };
  const roleOf = person => person ? person.role === "creator_admin" ? "Admin" : person.workspace_role === "lead" ? "Lead" : "Member" : teamState.loading ? "Loading role…" : "Role unavailable";
  const visible = items.filter(item => {
    const matchStatus = filter === "all" || (filter === "active" ? ["reviewing", "planned"].includes(item.status) : filter === "completed" ? !activeStatuses.includes(item.status) : item.status === filter);
    const haystack = [nameOf(item), item.what_noticed, item.suggested_change, item.page_label, item.process_id, item.active_common_issue, item.selected_tab, item.current_section, item.active_device, item.active_caller_role, item.route_id, item.type, item.status].join(" ").toLowerCase();
    return matchStatus && (type === "all" || item.type === type) && haystack.includes(query.trim().toLowerCase());
  }).sort((a, b) => (sort === "oldest" ? 1 : -1) * (new Date(a.created_at || 0) - new Date(b.created_at || 0)));
  const members = (teamState.data || []).filter(person => person.id && person.id !== adminId && [person.username, person.initials].join(" ").toLowerCase().includes(memberQuery.trim().toLowerCase()));
  const filteredSelection = selected && visible.some(item => item.id === selected.id) ? selected : null;
  async function openMessaging() {
    setMessageError("");
    try { setAdminId(await currentFeedbackUser()); }
    catch (error) { setMessageError(error.message || "Could not open private messaging."); }
  }
  function toggleQueueMinimized() {
    if (queueMinimized) {
      setQueueMinimized(false);
      window.requestAnimationFrame(() => window.scrollTo(0, queueScrollPosition.current));
    } else {
      queueScrollPosition.current = window.scrollY || 0;
      setQueueMinimized(true);
    }
  }
  async function changeStatus(item, status) {
    if (status === item.status || updatingId) return;
    setUpdatingId(item.id);
    setActionError("");
    try { await updateFeedbackStatus(item.id, status); setRefreshVersion(value => value + 1); }
    catch (error) { setActionError(error.message); }
    finally { setUpdatingId(""); }
  }
  async function moveReport(item) {
    if (updatingId) return;
    const deleting = !item.deleted_at;
    if (deleting && !window.confirm("Move this feedback report to Trash? It will disappear from the member’s inbox. Replies and files will be retained and you can restore it.")) return;
    setUpdatingId(item.id);
    setActionError("");
    try {
      const id = await currentFeedbackUser();
      await setFeedbackDeleted(item.id, deleting, id);
      setSelectedId(""); setReplyId(""); setMobileDetail(false);
      setRefreshVersion(value => value + 1);
    } catch(error) { setActionError(error.message || "Could not update report."); }
    finally { setUpdatingId(""); }
  }
  function openReport(item) {
    if (selectedId === item.id && mobileDetail) { setSelectedId(""); setMobileDetail(false); return; }
    setSelectedId(item.id);
    setMobileDetail(true);
  }
  function showDirect() {
    setMode("direct");
    setMobileDetail(false);
    if (!adminId) openMessaging();
  }
  function reporterIdentity(item) {
    const person = profilesById.get(item.reporter_user_id);
    const image = avatarUrl(person?.avatar_id);
    return <span className="fb-inbox-person">{image ? <img src={image} alt="" /> : <span className="fb-inbox-avatar">{person?.initials || "?"}</span>}<span><strong>{nameOf(item)}</strong><small>{roleOf(person)}</small></span></span>;
  }

  return <section className="console-view feedback-queue organized-feedback">
    <div className="fb-inbox-heading">
      <div><p className="eyebrow">Admin workspace</p><h1>Feedback Queue</h1><p>Review reports and reply privately to members.</p></div>
      <div className="fb-inbox-actions">
        <button type="button" onClick={() => setRefreshVersion(value => value + 1)} disabled={state.loading}>Refresh reports</button>
        <button type="button" aria-controls="feedback-queue-panel" aria-expanded={!queueMinimized} onClick={toggleQueueMinimized}>{queueMinimized ? "Restore Feedback Queue" : "Minimize Feedback Queue"}</button>
      </div>
    </div>
    {queueMinimized && <p role="status">Queue minimized. Your selection is retained.</p>}
    {actionError && <p role="alert">{actionError}</p>}
    {messageError && <div role="alert">{messageError} <button type="button" onClick={openMessaging}>Retry connection</button></div>}
    <div id="feedback-queue-panel" hidden={queueMinimized}>
      <div className="fb-inbox-modes" aria-label="Feedback workspace">
        <button type="button" aria-pressed={mode === "reports" && !trash} onClick={() => { setMode("reports"); setTrash(false); setFilter("all"); setSelectedId(""); setMobileDetail(false); }}>Feedback reports <span>{allItems.filter(item => !item.deleted_at).length}</span></button>
        <button type="button" aria-pressed={mode === "direct"} onClick={showDirect}>Direct messages</button>
        <button type="button" aria-pressed={mode === "reports" && trash} onClick={() => { setMode("reports"); setTrash(true); setFilter("all"); setSelectedId(""); setMobileDetail(false); }}>Trash <span>{allItems.filter(item => item.deleted_at).length}</span></button>
      </div>
      <div hidden={mode !== "reports"}>
        {state.loading && <p role="status">Loading secure reports…</p>}
        {state.error && <p role="alert">{state.error}</p>}
        <div className="fb-inbox-filters" aria-label="Filter feedback reports">
          {[["all","All reports",items.length],["new","New",items.filter(item => item.status === "new").length],["active","In progress",items.filter(item => ["reviewing","planned"].includes(item.status)).length],["completed","Completed",items.filter(item => !activeStatuses.includes(item.status)).length]].map(([value,label,count]) =>
            <button type="button" key={value} aria-pressed={filter === value} onClick={() => { setFilter(value); setMobileDetail(false); }}>{label} <span>{count}</span></button>)}
        </div>
        <div className="fb-inbox-toolbar">
          <label className="fb-inbox-search">Search reports<input type="search" value={query} placeholder="Search sender, issue or page…" onChange={event => { setQuery(event.target.value); setMobileDetail(false); }} /></label>
          <label>Status<select value={filter} onChange={event => { setFilter(event.target.value); setMobileDetail(false); }}><option value="all">All statuses</option><option value="active">In progress</option><option value="completed">Completed</option>{FEEDBACK_STATUSES.map(status => <option key={status} value={status}>{status}</option>)}</select></label>
          <label>Type<select value={type} onChange={event => { setType(event.target.value); setMobileDetail(false); }}><option value="all">All types</option>{types.map(value => <option key={value} value={value}>{displayLabel(value)}</option>)}</select></label>
          <label>Sort<select value={sort} onChange={event => setSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label>
        </div>
        <div className={"fb-inbox-grid" + (mobileDetail && filteredSelection ? " showing-detail" : "")}>
          <section className="fb-inbox-list" aria-label="Feedback reports list">
            <div className="fb-inbox-list-heading"><strong>Reports</strong><span>{visible.length} shown</span></div>
            {visible.map(item => <button type="button" key={item.id} className="fb-inbox-row" aria-expanded={!!filteredSelection && selectedId === item.id} aria-label={(filteredSelection && selectedId === item.id ? "Collapse" : "Expand") + " feedback " + item.id} onClick={() => openReport(item)}>
              <span className="fb-inbox-row-top">{reporterIdentity(item)}<span className={"fb-inbox-status status-" + item.status}>{item.status}</span></span>
              <span className="fb-inbox-preview">{item.what_noticed || "No description provided."}</span>
              {item.current_section && <span className="fb-inbox-row-meta" style={{overflowWrap:"anywhere"}}>{item.current_section}</span>}
              <span className="fb-inbox-row-meta"><span>{displayLabel(item.type)} · {item.page_label || "Page unavailable"}{item.attachments?.length ? " · " + item.attachments.length + " files" : ""}</span><time dateTime={item.created_at || undefined}>{dateLabel(item.created_at)}</time></span>
            </button>)}
            {!state.loading && !state.error && !visible.length && <div className="fb-inbox-empty"><strong>{items.length ? "No matching reports" : "No feedback yet"}</strong><p>{items.length ? "Try a different search or filter." : "Submitted user reports will appear here."}</p></div>}
          </section>
          <section className="fb-inbox-detail" aria-label="Selected feedback report">
            {!filteredSelection ? <div className="fb-inbox-empty"><h2>Select a report</h2><p>Read the report, update its status or open a private reply.</p></div> : <>
              <button className="fb-inbox-back" type="button" onClick={() => setMobileDetail(false)}>← Back to reports</button>
              <div className="fb-inbox-detail-heading">
                <div>{reporterIdentity(filteredSelection)}<p>{displayLabel(filteredSelection.type)} · {dateLabel(filteredSelection.created_at)}</p></div>
                <label>Status<select aria-label={"Status for feedback " + filteredSelection.id} value={filteredSelection.status} disabled={!!updatingId || trash} onChange={event => changeStatus(filteredSelection, event.target.value)}>{FEEDBACK_STATUSES.map(status => <option value={status} key={status}>{status}</option>)}</select></label>
              </div>
              <div className="fb-inbox-page"><span>{trash ? "In Trash. Restore to resume the conversation." : "Report management"}</span><button type="button" className="fb-delete-button" disabled={!!updatingId} onClick={() => moveReport(filteredSelection)}>{trash ? "Restore feedback" : "Delete feedback"}</button></div>
              <div className="fb-inbox-section"><h2>Report details</h2>
                <section aria-label="Reported location" className="fb-inbox-context"><h3>Reported location</h3><dl>{[["Page",filteredSelection.page_label],["Tab",filteredSelection.selected_tab],["Exact path / step",filteredSelection.current_section],["Device",filteredSelection.active_device],["Caller role",filteredSelection.active_caller_role]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value || "Not captured"}</dd></div>)}</dl></section>
                <h3>What they noticed</h3><p className="fb-inbox-body">{filteredSelection.what_noticed || "No description provided."}</p>
                {filteredSelection.suggested_change && <><h3>Suggested change</h3><p className="fb-inbox-body">{filteredSelection.suggested_change}</p></>}
                {!!filteredSelection.attachments?.length && <><h3>Attachments ({filteredSelection.attachments.length})</h3><FeedbackFiles files={filteredSelection.attachments}/></>}
                <div className="fb-inbox-page"><span>{filteredSelection.page_label || "Page unavailable"}{filteredSelection.process_id ? " · " + filteredSelection.process_id : ""}{filteredSelection.active_common_issue ? " · " + filteredSelection.active_common_issue : ""}</span><button type="button" onClick={() => onOpenPage?.(filteredSelection)}>Open Page</button></div>
              </div>
              <div className="fb-inbox-section"><div className="fb-inbox-section-heading"><h2>Private conversation</h2>{!trash && filteredSelection.reporter_user_id && <button type="button" onClick={() => { setReplyId(value => value === filteredSelection.id ? "" : filteredSelection.id); if (!adminId) openMessaging(); }}>{replyId === filteredSelection.id ? "Close private reply" : "Reply privately"}</button>}</div>
                {!trash && replyId === filteredSelection.id && adminId ? <PrivateConversation key={filteredSelection.id} recipientId={filteredSelection.reporter_user_id} feedbackId={filteredSelection.id} ownUserId={adminId} title="Private feedback conversation"/> : <p>Open the conversation to read or send a private reply.</p>}
              </div>
              <details className="fb-inbox-context"><summary>Captured screen context</summary><dl>{[["Route",filteredSelection.route_id],["Selected tab",filteredSelection.selected_tab],["Section",filteredSelection.current_section],["Device filter",filteredSelection.active_device],["Caller role",filteredSelection.active_caller_role],["Common issue",filteredSelection.active_common_issue],["Process",filteredSelection.process_id],["Category",filteredSelection.category_id],["Viewport",filteredSelection.viewport_width && filteredSelection.viewport_height ? filteredSelection.viewport_width + " × " + filteredSelection.viewport_height : ""],["Page path",[filteredSelection.page_path,filteredSelection.page_hash].filter(Boolean).join("")],["Browser",filteredSelection.browser_user_agent],["Client time",filteredSelection.client_reported_at ? dateLabel(filteredSelection.client_reported_at) : ""]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl></details>
              {updatingId === filteredSelection.id && <p role="status">Saving status…</p>}
              {!!filteredSelection.history?.length && <div className="fb-inbox-section fb-inbox-history"><h3>Status history</h3><ul>{filteredSelection.history.slice(-3).map((history,index) => <li key={history.created_at + "-" + index}><span>{history.previous_status || "new"} → {history.new_status}</span><small>{dateLabel(history.created_at)}</small></li>)}</ul></div>}
            </>}
          </section>
        </div>
      </div>
      <div hidden={mode !== "direct"}>
        <div className={"fb-inbox-grid" + (mobileDetail && directRecipient ? " showing-detail" : "")}>
          <section className="fb-inbox-list" aria-label="Choose a member"><div className="fb-inbox-list-heading"><strong>Members</strong></div>
            <label className="fb-inbox-member-search">Find a member<input type="search" placeholder="Name or initials…" value={memberQuery} onChange={event => setMemberQuery(event.target.value)}/></label>
            {teamState.loading && <p role="status">Loading members…</p>}{teamState.error && <p role="alert">{teamState.error}</p>}
            {members.map(person => <button type="button" className="fb-inbox-row" key={person.id} aria-pressed={directRecipient === person.id} onClick={() => { setDirectRecipient(person.id); setMobileDetail(true); }}>{reporterIdentity({reporter_user_id:person.id})}</button>)}
            {!teamState.loading && !members.length && <p className="fb-inbox-empty">No matching members.</p>}
          </section>
          <section className="fb-inbox-detail" aria-label="Direct message conversation">
            {directRecipient && adminId ? <><button type="button" className="fb-inbox-back" onClick={() => setMobileDetail(false)}>← Back to members</button><div className="fb-inbox-detail-heading">{reporterIdentity({reporter_user_id:directRecipient})}</div><PrivateConversation key={directRecipient} recipientId={directRecipient} ownUserId={adminId} title="Direct conversation"/></> : <div className="fb-inbox-empty"><h2>Choose a member</h2><p>Start or continue a private conversation.</p></div>}
          </section>
        </div>
      </div>
    </div>
  </section>;
}
