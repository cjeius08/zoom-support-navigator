import { useEffect, useMemo, useRef, useState } from "react";
import { assetUrl } from "../../lib/assetUrl";
import { buildCallGuide, PLATFORM_LABELS, processSections } from "./processText";
import { tier1Source, TIER1_SCOPE_NOTICE } from "./sourceScope";
import { COMMON_ISSUE_ROUTES, approvedEndPathsForProcess, orderedSourcesForRoute } from "./commonIssueRoutes";
import { relatedTrainingForCategory } from "../../data/trainingVideos";
import { useDialogFocus } from "../../lib/useDialogFocus";
import { FavoriteToggle } from "../favorites/FavoriteToggle";
import { buildGuidedDocumentationPreview } from "./guidedDocumentation";
import { possibleRoadblocksForProcess } from "../../data/processRoadblocks";

const TABS = [
  ["quick", "Call Guide"],
  ["visual", "Visual Guide"],
  ["source", "Source Pages"],
  ["full", "Full Process"],
];


const DEVICE_TO_PLATFORM = {
  Windows: 'windows',
  Mac: 'macos',
  iPhone: 'ios',
  Android: 'android',
  Browser: 'web',
}

const PLATFORM_TO_DEVICE = {
  windows: 'Windows',
  macos: 'Mac',
  ios: 'iPhone',
  android: 'Android',
  web: 'Browser',
}

const trainingCategoryByProcessCategory = {
  join: "Joining Meetings",
  audio: "Audio & Microphone",
  video: "Camera & Video",
  controls: "Meeting Controls",
  sharing: "Screen Sharing",
  devices: "Devices & App",
};

export function ProcessDrawer({ process, onClose, onOpenTraining, initialDevice = null, initialRole = null, initialSourceRouteId = null, onOpenRoute, onContextChange = null, onCallResolved = null, onAddToDocumentation = null, onTrackEvent, isFavorite = false, favoriteBusy = false, onToggleFavorite = () => {}, callTracker = null }) {
  const [tab, setTab] = useState("quick");
  const [selectedPlatform, setSelectedPlatform] = useState("");
  const [selectedRoute, setSelectedRoute] = useState("");
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [outcome, setOutcome] = useState("active");
  const [stepResults, setStepResults] = useState({});
  const [troubleshootingHistory, setTroubleshootingHistory] = useState([]);
  const [documentationPreviewOpen, setDocumentationPreviewOpen] = useState(false);
  const [documentationAdded, setDocumentationAdded] = useState(false);
  const dialogRef = useRef(null);
  const copyResetRef = useRef(null);
  const [copyState, setCopyState] = useState({ id: "", status: "" });
  const scopedProcess = useMemo(() => tier1Source(process), [process]);
  const guide = useMemo(() => buildCallGuide(scopedProcess), [scopedProcess]);
  const requestedPlatform = DEVICE_TO_PLATFORM[initialDevice] || "";
  const needsDeviceChoice = Boolean((guide.deviceSelectionRequired && guide.availablePlatforms.length > 1) || (requestedPlatform && guide.availablePlatforms.length && !guide.availablePlatforms.includes(requestedPlatform)));
  const defaultPlatform = requestedPlatform
    ? requestedPlatform
    : (guide.availablePlatforms.length === 1 ? guide.availablePlatforms[0] : "");
  const relatedRoutes = useMemo(
    () => COMMON_ISSUE_ROUTES.filter((route) => route.processIds?.includes(process.id)),
    [process.id],
  );
  const sourceRoute = useMemo(
    () => COMMON_ISSUE_ROUTES.find((route) => route.id === initialSourceRouteId) || null,
    [initialSourceRouteId],
  );
  const sourceDevice = PLATFORM_TO_DEVICE[selectedPlatform || requestedPlatform] || null;
  const approvedEndPaths = useMemo(
    () => approvedEndPathsForProcess(process.id, {
      sourceRouteId: initialSourceRouteId,
      device: sourceDevice,
    }),
    [process.id, initialSourceRouteId, sourceDevice],
  );
  const possibleRoadblocks = useMemo(
    () => possibleRoadblocksForProcess(process, { sourceRouteId: initialSourceRouteId }),
    [process, initialSourceRouteId],
  );
  const officialSources = useMemo(() => {
    const sources = new Map();
    for (const route of relatedRoutes) {
      for (const source of orderedSourcesForRoute(route, {
        device: sourceDevice,
        processId: process.id,
      })) {
        if (source?.url && !sources.has(source.url)) sources.set(source.url, source);
      }
    }
    return [...sources.values()];
  }, [relatedRoutes, sourceDevice, process.id]);
  const eligibleSteps = useMemo(
    () => guide.steps.filter((step) =>
      !selectedPlatform || step.platforms.length === 0 || step.platforms.includes(selectedPlatform)
    ),
    [guide.steps, selectedPlatform],
  );
  const routeOptions = useMemo(() => {
    const options = [];
    const seen = new Set();
    for (const step of eligibleSteps) {
      const id = step.routeId || "main";
      if (seen.has(id)) continue;
      seen.add(id);
      options.push({ id, label: step.routeLabel || "Main approved steps" });
    }
    return options;
  }, [eligibleSteps]);
  const activeRouteId = routeOptions.some((route) => route.id === selectedRoute)
    ? selectedRoute
    : (routeOptions[0]?.id || "main");
  const activeSteps = useMemo(
    () => eligibleSteps.filter((step) => (step.routeId || "main") === activeRouteId),
    [eligibleSteps, activeRouteId],
  );
  const currentStep = activeSteps[currentStepIndex] || null;
  const documentationPreview = useMemo(
    () => buildGuidedDocumentationPreview({
      process,
      sourceRoute,
      device: sourceDevice,
      steps: activeSteps,
      currentStepIndex,
      outcome,
      stepResults,
    }),
    [process, sourceRoute, sourceDevice, activeSteps, currentStepIndex, outcome, stepResults],
  );
  const noApprovedDevicePath = Boolean(scopedProcess.scopeGap || !activeSteps.length || (selectedPlatform && guide.availablePlatforms.length && !guide.availablePlatforms.includes(selectedPlatform)));
  const quickFlow = guide.quickGuide.find((line) => line.includes("→")) || guide.quickGuide[0] || "";
  const requirementLines = guide.callouts
    .filter((callout) => callout.kind === "requirement")
    .flatMap((callout) => callout.lines);

  useDialogFocus(dialogRef, true, onClose);
  useEffect(() => () => window.clearTimeout(copyResetRef.current), []);
  useEffect(() => {
    setSelectedPlatform(defaultPlatform);
    setSelectedRoute("");
    setCurrentStepIndex(0);
    setStepResults({});
    setOutcome("active");
    setDocumentationPreviewOpen(false);
    setDocumentationAdded(false);
    setTroubleshootingHistory([]);
  }, [process.id, defaultPlatform]);

  function copyLabel(id, defaultLabel) {
    if (copyState.id !== id) return defaultLabel;
    return copyState.status === "copied" ? "Copied ✓" : "Copy failed";
  }

  async function copyText(text, id) {
    window.clearTimeout(copyResetRef.current);
    onTrackEvent?.({
      eventType: "copy_action",
      routeId: "navigator",
      processId: process.id,
      categoryId: process.category,
      toolId: id,
    });
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      setCopyState({ id, status: "copied" });
    } catch {
      setCopyState({ id, status: "failed" });
    }
    copyResetRef.current = window.setTimeout(
      () => setCopyState({ id: "", status: "" }),
      1600,
    );
  }
  async function copySteps() {
    if (noApprovedDevicePath || (needsDeviceChoice && !selectedPlatform)) return;
    const stepsToCopy = selectedPlatform ? activeSteps : (activeSteps.length ? activeSteps : guide.steps);
    if (!stepsToCopy.length) return;
    await copyText(
      stepsToCopy
        .map((step, index) =>
          `${index + 1}. ${step.title}\n${[...step.instructions, ...step.confirmations].join("\n")}`
        )
        .join("\n\n"),
      "quick-steps",
    );
  }

  function resetProgress() {
    setCurrentStepIndex(0);
    setStepResults({});
    setOutcome("active");
    setDocumentationPreviewOpen(false);
    setDocumentationAdded(false);
    setTroubleshootingHistory([]);
  }

  function rememberTroubleshootingState() {
    setTroubleshootingHistory((current) => [
      ...current,
      {
        selectedRoute,
        currentStepIndex,
        stepResults,
        outcome,
        documentationPreviewOpen,
        documentationAdded,
      },
    ]);
  }

  function goBackTroubleshooting() {
    const previous = troubleshootingHistory[troubleshootingHistory.length - 1];
    if (!previous) return;
    setTroubleshootingHistory((current) => current.slice(0, -1));
    setSelectedRoute(previous.selectedRoute);
    setCurrentStepIndex(previous.currentStepIndex);
    setStepResults(previous.stepResults || {});
    setOutcome(previous.outcome);
    setDocumentationPreviewOpen(previous.documentationPreviewOpen);
    setDocumentationAdded(previous.documentationAdded);
    onTrackEvent?.({
      eventType: "guide_back",
      routeId: "navigator",
      processId: process.id,
      categoryId: process.category,
      toolId: "previous_troubleshooting_step",
    });
  }

  function selectPlatform(platform) {
    setSelectedPlatform(platform);
    setSelectedRoute("");
    resetProgress();
    const device = PLATFORM_TO_DEVICE[platform] || null;
    if (device) onContextChange?.({ device });
    onTrackEvent?.({
      eventType: "guide_device_selected",
      routeId: "navigator",
      processId: process.id,
      categoryId: process.category,
      toolId: `device_${platform}`,
    });
  }

  function selectGuideRoute(routeId) {
    rememberTroubleshootingState();
    setSelectedRoute(routeId);
    setCurrentStepIndex(0);
    setStepResults({});
    setOutcome("active");
    setDocumentationPreviewOpen(false);
    setDocumentationAdded(false);
    onTrackEvent?.({
      eventType: "guide_path_selected",
      routeId: "navigator",
      processId: process.id,
      categoryId: process.category,
      toolId: `path_${routeId}`,
    });
  }

  function stopAtBoundary() {
    rememberTroubleshootingState();
    setDocumentationPreviewOpen(false);
    setDocumentationAdded(false);
    setOutcome("stopped");
  }

  function markResolved() {
    rememberTroubleshootingState();
    setDocumentationPreviewOpen(false);
    setDocumentationAdded(false);
    setOutcome("resolved");
    onCallResolved?.();
    onTrackEvent?.({
      eventType: "guide_outcome",
      routeId: "navigator",
      processId: process.id,
      categoryId: process.category,
      toolId: "resolved",
    });
  }

  function markNotResolved(result = "not-resolved") {
    rememberTroubleshootingState();
    setStepResults(current => ({ ...current, [currentStepIndex]: result }));
    if (currentStepIndex < activeSteps.length - 1) {
      setCurrentStepIndex((index) => index + 1);
      return;
    }
    setDocumentationPreviewOpen(false);
    setDocumentationAdded(false);
    setOutcome("exhausted");
    onTrackEvent?.({
      eventType: "guide_outcome",
      routeId: "navigator",
      processId: process.id,
      categoryId: process.category,
      toolId: "not_resolved_after_path",
    });
  }
  function addDocumentationPreview() {
    if (!documentationPreview || !onAddToDocumentation) return
    onAddToDocumentation({
      ...documentationPreview,
      id: `guided-${process.id}-${Date.now()}`,
    })
    setDocumentationAdded(true)
    onTrackEvent?.({
      eventType: "documentation_handoff",
      routeId: "navigator",
      processId: process.id,
      categoryId: process.category,
      toolId: "guided_process_to_call_documentation",
    })
  }

  function selectTab(id, { focus = false } = {}) {
    setTab(id);
    onTrackEvent?.({
      eventType: "tool_open",
      routeId: "navigator",
      processId: process.id,
      categoryId: process.category,
      toolId: `tab_${id}`,
    });
    if (focus) {
      document.getElementById(`process-tab-${id}`)?.focus();
    }
  }

  function handleTabKey(event, index) {
    let nextIndex = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % TABS.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + TABS.length) % TABS.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    selectTab(TABS[nextIndex][0], { focus: true });
  }

  function openVisual(visual) {
    const index = process.visualReferences?.indexOf(visual) ?? -1;
    selectTab("visual");
    window.setTimeout(
      () =>
        document
          .getElementById(`visual-${index}`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      0,
    );
  }
  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <aside
        ref={dialogRef}
        tabIndex={-1}
        className="process-drawer"
        data-feedback-tab={TABS.find(([id]) => id === tab)?.[1]}
        data-feedback-section={[process.title.trim(), tab === "quick" ? routeOptions.find(route => route.id === activeRouteId)?.label : null, tab === "quick" && outcome === "active" && !noApprovedDevicePath && currentStep ? `Step ${currentStepIndex + 1}: ${currentStep.title}` : null, tab === "quick" && outcome !== "active" ? `Outcome: ${outcome}` : null].filter(Boolean).join(" › ")}
        data-feedback-device={sourceDevice || ""}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
      >
        <header className="drawer-header">
          <div>
            <span className="process-category">{process.category}</span>
            <h2 id="drawer-title">{process.title}</h2>
            <p>{process.purpose}</p>
          </div>
          <div className="drawer-header-actions">
            <button
              className="drawer-close"
              aria-label="Close process"
              onClick={onClose}
            >
              ×
            </button>
            <FavoriteToggle
              active={isFavorite}
              busy={favoriteBusy}
              label={process.title}
              onToggle={onToggleFavorite}
            />
          </div>
        </header>
        {callTracker}
        <div className="process-tabs" role="tablist" aria-label="Process views">
          {TABS.map(([id, label], index) => (
            <button
              key={id}
              id={`process-tab-${id}`}
              role="tab"
              aria-selected={tab === id}
              aria-controls="process-tabpanel"
              tabIndex={tab === id ? 0 : -1}
              onKeyDown={(event) => handleTabKey(event, index)}
              onClick={() => selectTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <div
          className="drawer-content"
          id="process-tabpanel"
          role="tabpanel"
          aria-labelledby={`process-tab-${tab}`}
          tabIndex={0}
        >
          {process.sourceDisclosure && <p className="guide-device-hint" role="note">{process.sourceDisclosure}</p>}
          {tab === "quick" && (
            <section className="call-guide guided-process" aria-label="Call Guide">
              {troubleshootingHistory.length > 0 && (
                <div className="guide-troubleshooting-back-row">
                  <button
                    type="button"
                    className="guide-back-step"
                    aria-label="Back to previous troubleshooting step"
                    onClick={goBackTroubleshooting}
                  >
                    ← Back
                  </button>
                  <small>Return to the previous troubleshooting step or result.</small>
                </div>
              )}
              <div className="section-heading">
                <div>
                  <p className="eyebrow">Live-call assist</p>
                  <h3>Guided Call Guide</h3>
                  <p className="guided-process-intro">One approved action at a time. Confirm the original issue is resolved before marking it resolved.</p>
                </div>
                <button onClick={copySteps} disabled={noApprovedDevicePath || (needsDeviceChoice && !selectedPlatform)}>
                  {copyLabel("quick-steps", "Copy Current Path")}
                </button>
              </div>

              <p className="guide-device-hint">{scopedProcess.scopeNotice || TIER1_SCOPE_NOTICE}</p>
              {needsDeviceChoice && (
                <section className="guide-device-picker" aria-label="Choose customer device">
                  <p className="eyebrow">1 · Device</p>
                  <h3>What device is the customer using?</h3>
                  <div className="guide-device-options">
                    {guide.availablePlatforms.map((platform) => (
                      <button
                        type="button"
                        key={platform}
                        aria-pressed={selectedPlatform === platform}
                        onClick={() => selectPlatform(platform)}
                      >
                        {PLATFORM_LABELS[platform] || platform}
                      </button>
                    ))}
                  </div>
                  {!selectedPlatform && <p className="guide-device-hint">Choose a device so Ozzie only shows instructions supported for that platform.</p>}
                </section>
              )}

              {(!needsDeviceChoice || selectedPlatform) && (
                <>
                  {routeOptions.length > 1 && (
                    <section className="guide-path-picker">
                      <label htmlFor="guide-path-select">
                        <span className="eyebrow">Approved path</span>
                        <strong>What are you trying to do?</strong>
                      </label>
                      <select
                        id="guide-path-select"
                        value={activeRouteId}
                        onChange={(event) => selectGuideRoute(event.target.value)}
                      >
                        {routeOptions.map((route) => (
                          <option key={route.id} value={route.id}>{route.label}</option>
                        ))}
                      </select>
                    </section>
                  )}

                  {quickFlow && (
                    <div className="guide-flow-line">
                      <span>Quick flow</span>
                      <strong>{quickFlow}</strong>
                    </div>
                  )}

                  {currentStepIndex === 0 && outcome === "active" && guide.whatToAsk.some(question => question.origin === "source") && (
                    <details className="approved-details what-to-ask-details">
                      <summary>Questions that may change the path</summary>
                      <ul>
                        {guide.whatToAsk.filter(question => question.origin === "source").map((question, index) => (
                          <li key={index}>{question.text}</li>
                        ))}
                      </ul>
                    </details>
                  )}

                  {currentStepIndex === 0 && outcome === "active" && requirementLines.length > 0 && (
                    <details className="approved-details">
                      <summary>Before you start · approved requirements</summary>
                      {requirementLines.map((line, index) => <p key={index}>{line}</p>)}
                    </details>
                  )}

                  {outcome === "active" && noApprovedDevicePath && (
                    <section className="guide-coverage-gap" role="status">
                      <p className="eyebrow">Approved guide coverage gap</p>
                      <h3>No supported guided steps are available here{selectedPlatform ? ` for ${PLATFORM_LABELS[selectedPlatform] || selectedPlatform}` : ""}.</h3>
                      <p>Consult the original process and approved Tier 1 boundary. Ozzie will not substitute another platform’s instructions or invent a missing step.</p>
                      <div>
                        <button type="button" onClick={() => setTab("full")}>Open Full Process</button>
                        <button type="button" onClick={() => setTab("source")}>Open Source Pages</button>
                      </div>
                    </section>
                  )}

                  {outcome === "active" && !noApprovedDevicePath && currentStep && (
                    <article className="call-step-card guided-current-step">
                      <div className="guide-progress" aria-label={`Step ${currentStepIndex + 1} of ${activeSteps.length}`}>
                        <span>Step {currentStepIndex + 1} of {activeSteps.length}</span>
                        <progress value={currentStepIndex + 1} max={activeSteps.length} />
                      </div>
                      <div className="call-step-heading">
                        <span>Do this now</span>
                        <h3>{currentStep.title}</h3>
                        <button
                          onClick={() =>
                            copyText(
                              [
                                currentStep.title,
                                ...currentStep.instructions,
                                ...currentStep.confirmations,
                                ...currentStep.scripts,
                              ].join("\n"),
                              `step-${currentStepIndex}`,
                            )
                          }
                        >
                          {copyLabel(`step-${currentStepIndex}`, "Copy Step")}
                        </button>
                      </div>

                      {currentStep.instructions.length > 0 && (
                        <div className="guide-primary-actions">
                          <ul>
                            {currentStep.instructions.slice(0, 3).map((line, lineIndex) => (
                              <li key={lineIndex}>{line}</li>
                            ))}
                          </ul>
                          {currentStep.instructions.length > 3 && (
                            <details className="approved-details">
                              <summary>More approved detail ({currentStep.instructions.length - 3})</summary>
                              <ul>
                                {currentStep.instructions.slice(3).map((line, lineIndex) => (
                                  <li key={lineIndex}>{line}</li>
                                ))}
                              </ul>
                            </details>
                          )}
                        </div>
                      )}

                      {currentStep.confirmations.length > 0 && (
                        <div className="step-confirm">
                          <p className="eyebrow">Confirm</p>
                          {currentStep.confirmations.map((line, lineIndex) => (
                            <p key={lineIndex}>{line}</p>
                          ))}
                        </div>
                      )}

                      {currentStep.scripts.length > 0 && (
                        <div className="step-script-compact">
                          <button
                            type="button"
                            onClick={() => copyText(currentStep.scripts.join("\n\n"), `step-${currentStepIndex}-script`)}
                          >
                            {copyLabel(`step-${currentStepIndex}-script`, "Copy Script")}
                          </button>
                          <details className="approved-details step-scripts">
                            <summary>Suggested wording</summary>
                            {currentStep.scripts.map((script, scriptIndex) => (
                              <blockquote key={scriptIndex}>{script}</blockquote>
                            ))}
                          </details>
                        </div>
                      )}

                      {currentStep.visualReferences.map((visual, visualIndex) => (
                        <button
                          className="view-visual"
                          key={visualIndex}
                          onClick={() => openVisual(visual)}
                        >
                          View Visual
                        </button>
                      ))}

                      <p className="guide-device-hint">Choose the actual result. Completing a step does not mean the original issue is resolved. If the action cannot be performed, stop at the support boundary.</p>
                      <div className="guide-resolution-actions" aria-label="Step result">
                        <button type="button" className="guide-resolved" onClick={markResolved}>✓ Resolved / Done</button>
                        <button type="button" className="guide-not-resolved" onClick={() => markNotResolved()}>
                          {currentStepIndex < activeSteps.length - 1 ? "Not resolved → Next step" : "Not resolved → Next options"}
                        </button>
                        {currentStepIndex < activeSteps.length - 1 && <button type="button" onClick={() => markNotResolved("completed")}>Step completed → Continue</button>}
                        <button type="button" onClick={stopAtBoundary}>Stop at support boundary</button>
                      </div>

                    </article>
                  )}

                  {outcome === "resolved" && (
                    <section className="guide-resolution-state resolved" role="status">
                      <span>✓</span>
                      <div>
                        <p className="eyebrow">Resolved</p>
                        <h3>Stop here — no extra troubleshooting needed.</h3>
                        <p>The current approved path resolved the issue.</p>
                        <div className="guide-resolution-state-actions">
                          <button type="button" onClick={() => setDocumentationPreviewOpen(value => !value)}>
                            {documentationPreviewOpen ? 'Hide documentation preview' : 'Preview documentation'}
                          </button>
                          <button type="button" onClick={resetProgress}>Start this path again</button>
                        </div>
                      </div>
                    </section>
                  )}

                  {["exhausted", "stopped"].includes(outcome) && (
                    <section className="guide-resolution-state unresolved" role="status">
                      <span>→</span>
                      <div>
                        <p className="eyebrow">{outcome === "stopped" ? "Stopped at support boundary" : "Still not resolved"}</p>
                        <h3>Check whether a documented next path or referral condition actually applies.</h3>
                        <p>Ozzie will not guess a fix. Continue only with another documented route or the approved referral boundary.</p>
                        <p>Other paths in this document describe separate goals, not automatic next troubleshooting steps.</p>
                        <button type="button" onClick={() => selectTab("full")}>Review original process</button>

                        {outcome !== "stopped" && approvedEndPaths.length > 0 ? (
                          <section className="guide-endpath-group" aria-label="Next approved symptom routes">
                            <p className="eyebrow">Only if the symptom now matches</p>
                            <div className="guide-next-options">
                              {approvedEndPaths.map((option) => (
                                <button type="button" key={option.route.id} onClick={() => onOpenRoute?.(option.route.id, {
                                  device: sourceDevice,
                                  role: initialRole,
                                })}>
                                  <strong>{option.condition}</strong>
                                  <span>{option.route.title}</span>
                                  <small>{option.reason}</small>
                                </button>
                              ))}
                            </div>
                          </section>
                        ) : (
                          <div className="guide-no-next-route">
                            <strong>No additional approved symptom route applies automatically.</strong>
                            <p>Use the documented stop/referral boundary below rather than starting unrelated troubleshooting.</p>
                          </div>
                        )}

                        {possibleRoadblocks.length > 0 && (
                          <section className="guide-roadblock-options" aria-label="Possible Tier 1 roadblocks">
                            <div className="guide-roadblock-options-heading">
                              <p className="eyebrow">Possible roadblock</p>
                              <h3>If the approved process is exhausted, check what is actually blocking the next step.</h3>
                              <p>These are not automatic conclusions. Choose a boundary only when it matches what remains after the troubleshooting you completed.</p>
                            </div>
                            <div className="guide-roadblock-options-grid">
                              {possibleRoadblocks.map((item) => (
                                <details className="guide-roadblock-option" key={item.id}>
                                  <summary>
                                    <span>{item.title}</span>
                                    <small>Why this may fit →</small>
                                  </summary>
                                  <div>
                                    <p><strong>Why this may fit:</strong> {item.why}</p>
                                    <p><strong>Tier 1 boundary:</strong> {item.agentBoundary}</p>
                                    <p><strong>Next action:</strong> {item.nextAction}</p>
                                  </div>
                                </details>
                              ))}
                            </div>
                            <small className="guide-roadblock-source-note">Roadblock boundaries follow the approved Zoom Basic Support Boundaries / Referral Process. Ozzie does not select a roadblock automatically.</small>
                          </section>
                        )}

                        <div className="guide-resolution-state-actions">
                          <button type="button" onClick={() => setDocumentationPreviewOpen(value => !value)}>
                            {documentationPreviewOpen ? 'Hide documentation preview' : 'Preview documentation'}
                          </button>
                        </div>

                        <details className="approved-details referral-details">
                          <summary>When to stop / refer</summary>
                          {guide.referralDetails.map((line, index) => <p key={index}>{line}</p>)}
                          {guide.callouts
                            .filter((callout) => callout.kind === "referral" || callout.kind === "limitation")
                            .flatMap((callout) => callout.lines)
                            .map((line, index) => <p key={index}>{line}</p>)}
                        </details>
                      </div>
                    </section>
                  )}

                  {documentationPreviewOpen && documentationPreview && (
                    <section className="guide-documentation-preview" aria-label="Documentation handoff preview">
                      <div className="guide-documentation-preview-heading">
                        <div>
                          <p className="eyebrow">Call Documentation preview</p>
                          <h3>Only the troubleshooting that actually happened</h3>
                        </div>
                        {documentationAdded && <span role="status">Added to draft ✓</span>}
                      </div>
                      <dl>
                        <div>
                          <dt>Device</dt>
                          <dd>{documentationPreview.device || 'Not captured'}</dd>
                        </div>
                        <div>
                          <dt>Exact issue</dt>
                          <dd>{documentationPreview.exactIssue || 'Add the caller’s exact symptom manually in Call Documentation.'}</dd>
                        </div>
                        <div>
                          <dt>Steps attempted + result</dt>
                          <dd><pre>{documentationPreview.stepsResult}</pre></dd>
                        </div>
                        <div>
                          <dt>Resolution / next steps</dt>
                          <dd>{documentationPreview.resolutionNextSteps}</dd>
                        </div>
                        <div>
                          <dt>Outcome</dt>
                          <dd>{documentationPreview.outcome || 'Not selected yet'}</dd>
                        </div>
                      </dl>
                      <p className="guide-documentation-preview-note">Nothing is saved automatically. Existing caller details stay intact; troubleshooting text is added to the current Call Documentation draft only after you choose Add.</p>
                      {onAddToDocumentation && <button type="button" className="primary-action" onClick={addDocumentationPreview}>
                        {documentationAdded ? 'Added to Call Documentation' : 'Add to Call Documentation draft →'}
                      </button>}
                    </section>
                  )}

                  {guide.globalScripts.length > 0 && (
                    <details className="approved-details">
                      <summary>Additional approved source wording</summary>
                      {guide.globalScripts.map((script, index) => (
                        <div className="suggested-script" key={index}>
                          <blockquote>{script}</blockquote>
                          <button onClick={() => copyText(script, `global-script-${index}`)}>
                            {copyLabel(`global-script-${index}`, "Copy Script")}
                          </button>
                        </div>
                      ))}
                    </details>
                  )}

                  <section className="guide-source-trace">
                    <p className="eyebrow">Source traceability</p>
                    <h3>Approved process first. Official Zoom Support where available.</h3>
                    <p>The Call Guide reorganizes approved source instructions. Full Process preserves the approved text; Source Pages display original page images when available or the complete source text otherwise.</p>
                    {officialSources.length > 0 && (
                      <div>
                        {officialSources.map((source, index) => (
                          <a key={source.url} href={source.url} target="_blank" rel="noreferrer">
                            {index === 0 && sourceDevice ? `Matched to ${sourceDevice} — ` : 'Zoom Support — '}{source.title} ↗
                          </a>
                        ))}
                      </div>
                    )}
                  </section>

                  {trainingCategoryByProcessCategory[process.category] &&
                    relatedTrainingForCategory(trainingCategoryByProcessCategory[process.category]).length > 0 && (
                      <div className="related-training">
                        <p className="eyebrow">Related training</p>
                        <div>
                          {relatedTrainingForCategory(trainingCategoryByProcessCategory[process.category])
                            .slice(0, 3)
                            .map((video) => (
                              <button key={video.id} onClick={() => onOpenTraining?.(video.id)}>
                                {video.title}
                              </button>
                            ))}
                        </div>
                        <button onClick={() => onOpenTraining?.()}>Open Training &amp; Resources</button>
                      </div>
                    )}
                </>
              )}
            </section>
          )}
          {tab === "visual" && (
            <section aria-label="Visual Guide">
              {process.visualReferences?.length ? (
                <div className="visual-list">
                  {process.visualReferences.map((item, index) => (
                    <article
                      id={`visual-${index}`}
                      className="visual-card"
                      key={`${index}-${item.title}`}
                    >
                      <div className="visual-card-head">
                        <span>Visual {index + 1}</span>
                        <strong>{item.status || "Matched to process"}</strong>
                      </div>
                      <h3>{item.title}</h3>
                      <img
                        loading="lazy"
                        src={assetUrl(item.image)}
                        alt={item.title}
                      />
                      <div className="visual-guidance">
                        <div>
                          <b>Locate &amp; Guide</b>
                          <p>{item.documentStep}</p>
                          <p>{item.instruction}</p>
                        </div>
                        <div>
                          <b>Confirm</b>
                          <p>{item.expectedResult}</p>
                        </div>
                      </div>
                      <footer>
                        {item.platform && <span>{item.platform}</span>}
                        {item.sourceUrl && (
                          <a
                            href={item.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {item.sourceName || "Source"}
                          </a>
                        )}
                      </footer>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <h3>No visual reference available for this process yet</h3>
                  <p>
                    Use Call Guide or the source pages for source-backed
                    guidance.
                  </p>
                </div>
              )}
            </section>
          )}
          {tab === "source" && (
            <section aria-label="Source Pages">
              {process.images?.length ? (
                <div className="source-pages">
                  {process.images.map((image, index) => (
                    <figure key={image}>
                      <div>
                        <span>
                          Page {index + 1} of {process.images.length}
                        </span>
                        <a
                          href={assetUrl(image)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open full size
                        </a>
                      </div>
                      <img
                        loading="lazy"
                        src={assetUrl(image)}
                        alt={`${process.title} source page ${index + 1}`}
                      />
                    </figure>
                  ))}
                </div>
              ) : process.sourceText ? (
                <div className="source-pages">
                  <article className="full-process" aria-label="Complete source document text">
                    <h3>Full source text</h3>
                    <p>Original approved wording retained; page layout is not reproduced in this text view.</p>
                    <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.65 }}>{process.sourceText}</div>
                  </article>
                </div>
              ) : (
                <div className="empty-state">
                  <h3>No source pages available</h3>
                </div>
              )}
            </section>
          )}
          {tab === "full" && (
            <section className="full-process" aria-label="Full Process">
              {processSections(process.sourceText || process.text).map((section, index) => (
                <section
                  className={
                    section.heading.toLowerCase().includes("sample script")
                      ? "script-section"
                      : ""
                  }
                  key={`${index}-${section.heading}`}
                >
                  <h3>{section.heading}</h3>
                  {section.lines.map((line, lineIndex) => (
                    <p key={lineIndex}>{line}</p>
                  ))}
                </section>
              ))}
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
