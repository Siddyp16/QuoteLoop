"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  Download,
  FileJson,
  Save,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { currencies, type Currency, type Settings as SettingsType } from "@/lib/types";
import { quotesCsv } from "@/lib/export";
import { download, useDesk } from "./desk";

const commonTimezones = [
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "America/Phoenix",
  "America/Anchorage",
  "Pacific/Honolulu",
  "America/Toronto",
  "America/Vancouver",
  "Europe/London",
  "Europe/Dublin",
  "Europe/Berlin",
  "Europe/Paris",
  "Asia/Kolkata",
  "Australia/Sydney",
  "Australia/Melbourne",
  "Pacific/Auckland",
  "Africa/Johannesburg",
  "UTC",
];

function previewTemplate(template: string, businessName: string) {
  const replacements: Record<string, string> = {
    "[Customer Name]": "Sam Rivera",
    "[Service Description]": "Full interior & exterior detail",
    "[Business Name]": businessName.trim() || "My business",
  };
  return template.replace(
    /\[(Customer Name|Service Description|Business Name)\]/g,
    (token) => replacements[token],
  );
}

export function Settings() {
  const { state, demo, sandbox, email, now, busy, error, setError, open, save } = useDesk();
  const [draft, setDraft] = useState<SettingsType>(() => structuredClone(state.settings));
  const [previewStep, setPreviewStep] = useState<number | null>(null);

  const timezoneOptions = Array.from(
    new Set([state.settings.timezone, draft.timezone, ...commonTimezones]),
  );

  function updateStep(index: number, patch: Partial<SettingsType["schedule"][number]>) {
    setDraft((prev) => ({
      ...prev,
      schedule: prev.schedule.map((step, i) => (i === index ? { ...step, ...patch } : step)),
    }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const enabled = draft.schedule.filter((step) => step.enabled);
    const validOrder = enabled.every((step, i) => !i || step.days > enabled[i - 1].days);
    if (!validOrder) {
      setError("Enabled follow-up steps must use strictly increasing day offsets.");
      return;
    }
    await save({ type: "settings", settings: draft }, "Business settings saved");
  }

  function exportJson() {
    const payload = JSON.stringify(
      {
        exportedAt: now.toISOString(),
        product: "QuoteLoop",
        workspace: state,
      },
      null,
      2,
    );
    download("quoteloop-workspace.json", "application/json;charset=utf-8", payload);
  }

  return (
    <div className="settings-layout stack">
      <form className="stack" onSubmit={handleSubmit}>
        <section className="panel settings-section">
          <div className="section-heading">
            <div>
              <h2>Business profile</h2>
              <p className="subtle">
                Used on follow-up message previews, reporting defaults, and schedule timing.
              </p>
            </div>
            <button type="submit" className="btn primary" disabled={busy}>
              <Save size={16} />
              {busy ? "Saving…" : "Save settings"}
            </button>
          </div>

          <div className="field-grid">
            <label className="field">
              <span>Business name</span>
              <input
                required
                maxLength={120}
                value={draft.businessName}
                onChange={(e) => setDraft({ ...draft, businessName: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Business email</span>
              <input
                type="email"
                maxLength={254}
                placeholder="quotes@yourbusiness.com"
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              />
              <small>
                {email
                  ? `Account login: ${email}`
                  : "Shown for reference; this release never sends real outbound emails."}
              </small>
            </label>
            <label className="field">
              <span>Default currency</span>
              <select
                value={draft.currency}
                onChange={(e) => setDraft({ ...draft, currency: e.target.value as Currency })}
              >
                {currencies.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Business time zone</span>
              <select
                value={draft.timezone}
                onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
              >
                {timezoneOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
              <small>Follow-ups preserve local wall-clock time across DST changes.</small>
            </label>
          </div>
        </section>

        <section className="panel settings-section">
          <div className="section-heading">
            <div>
              <h2>Follow-up schedule &amp; templates</h2>
              <p className="subtle">
                Configure default check-in intervals after a quote is marked sent. Placeholders:{" "}
                <code>[Customer Name]</code>, <code>[Service Description]</code>,{" "}
                <code>[Business Name]</code>.
              </p>
            </div>
          </div>

          <div className="toggle-list">
            <label className="toggle-row">
              <input
                type="checkbox"
                checked={draft.followUps}
                onChange={(e) => setDraft({ ...draft, followUps: e.target.checked })}
              />
              <span>
                <strong>Enable follow-up reminders</strong>
                <small>
                  Turning this off cancels pending reminders across all active quotes. Existing
                  completed history is preserved.
                </small>
              </span>
            </label>

            <label className="toggle-row">
              <input
                type="checkbox"
                checked={draft.autoSimulate}
                onChange={(e) => setDraft({ ...draft, autoSimulate: e.target.checked })}
              />
              <span>
                <strong>Automatically simulate due follow-ups (test mode)</strong>
                <small>
                  Marks overdue follow-ups as simulated without sending real emails or texts.
                  Outbound email delivery is disabled in this release.
                </small>
              </span>
            </label>
          </div>

          <div className="notice flex gap-3">
            <ShieldAlert size={18} className="shrink-0" />
            <span>
              <strong>Outbound messaging is disabled by default.</strong> Templates are used for
              in-app previews and test-mode simulation only. No external emails or SMS messages are
              sent.
            </span>
          </div>

          <div className="step-list">
            {draft.schedule.map((step, index) => (
              <div key={index} className={`step-card ${step.enabled ? "" : "step-disabled"}`}>
                <div className="step-head">
                  <label className="toggle-inline">
                    <input
                      type="checkbox"
                      checked={step.enabled}
                      onChange={(e) => updateStep(index, { enabled: e.target.checked })}
                    />
                    <strong>Follow-up {index + 1}</strong>
                  </label>
                  <div className="step-controls">
                    <label className="inline-days">
                      <span>Days after sent</span>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        required
                        aria-label={`Follow-up ${index + 1} days after sent`}
                        value={step.days}
                        onChange={(e) =>
                          updateStep(index, {
                            days: Math.max(1, Math.min(365, Number(e.target.value) || 1)),
                          })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setPreviewStep(previewStep === index ? null : index)}
                    >
                      {previewStep === index ? "Hide preview" : "Preview"}
                    </button>
                  </div>
                </div>

                <label className="field">
                  <span className="sr-only">Follow-up {index + 1} message template</span>
                  <textarea
                    rows={4}
                    required
                    maxLength={2000}
                    value={step.template}
                    onChange={(e) => updateStep(index, { template: e.target.value })}
                  />
                </label>

                {previewStep === index && (
                  <div className="message-preview" aria-label={`Follow-up ${index + 1} preview`}>
                    <small>Example preview</small>
                    <pre>{previewTemplate(step.template, draft.businessName)}</pre>
                  </div>
                )}
              </div>
            ))}
          </div>

          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}

          <div className="form-footer">
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => {
                setDraft(structuredClone(state.settings));
                setError("");
              }}
            >
              Reset unsaved changes
            </button>
            <button type="submit" className="btn primary" disabled={busy}>
              <Save size={16} />
              {busy ? "Saving…" : "Save settings"}
            </button>
          </div>
        </section>
      </form>

      <section className="panel settings-section plan-card">
        <div className="section-heading">
          <div>
            <h2>Subscription &amp; plan</h2>
            <p className="subtle">
              Billing is not active in this MVP release. No payment details are collected or
              charged.
            </p>
          </div>
          <span className="badge accepted">
            <Sparkles size={13} /> {demo ? "Local Demo Mode" : "Early Access (Free)"}
          </span>
        </div>
        <div className="plan-summary">
          <div>
            <strong>QuoteLoop Pro — $19/month (proposed)</strong>
            <p className="subtle">
              Planned future subscription with a 14-day free trial, unlimited quote tracking within
              reasonable limits, custom follow-up schedules, analytics, and verified email
              automation once approved.
            </p>
          </div>
          <ul className="plan-perks">
            <li>
              <Check size={15} /> Isolated workspace &amp; customer directory
            </li>
            <li>
              <Check size={15} /> Timezone-aware follow-up queue &amp; CSV export
            </li>
            <li>
              <Check size={15} /> Live billing requires explicit owner approval before launch
            </li>
          </ul>
        </div>
      </section>

      <section className="panel settings-section">
        <div className="section-heading">
          <div>
            <h2>Data export</h2>
            <p className="subtle">
              Download your quotes for spreadsheets or export a full workspace snapshot in JSON.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn"
            onClick={() =>
              download("quoteloop-quotes.csv", "text/csv;charset=utf-8", quotesCsv(state, now))
            }
          >
            <Download size={16} /> Export quotes (CSV)
          </button>
          <button type="button" className="btn" onClick={exportJson}>
            <FileJson size={16} /> Export workspace (JSON)
          </button>
        </div>
      </section>

      {sandbox ? (
        <section className="panel settings-section">
          <div className="section-heading">
            <div>
              <h2>Reset interactive demo</h2>
              <p className="subtle">
                Reloads the fictional sample workspace. Ready to track your real business quotes? Create a free account anytime.
              </p>
            </div>
            <button
              type="button"
              className="btn"
              onClick={() => window.location.reload()}
            >
              Reset sample data
            </button>
          </div>
        </section>
      ) : (
        <section className="panel settings-section danger-zone">
          <div className="section-heading">
            <div>
              <h2>{demo ? "Reset or delete demo workspace" : "Delete account"}</h2>
              <p className="subtle">
                {demo
                  ? "Permanently deletes this local demo workspace and signs you out. Export any data you want to keep first."
                  : "Permanently removes your account, workspace, customers, quotes, and follow-up history. Password confirmation is required."}
              </p>
            </div>
            <button
              type="button"
              className="btn danger"
              onClick={() => open({ type: "delete" })}
            >
              <AlertTriangle size={16} />
              {demo ? "Delete demo workspace" : "Delete account"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
