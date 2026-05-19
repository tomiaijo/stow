"use client";

import { useEffect, useRef, useState } from "react";
import { type RiskMode } from "@stow/shared";
import { useRouter } from "next/navigation";

import { Button, Input, Select } from "@/components/ui/form-controls";
import { suppliers } from "@/lib/demo-data";
import { readOrganizationContext, type OrganizationContext } from "@/lib/organization-context";
import { queueRunPacket } from "@/lib/run-queue-client";
import { hasSupabaseEnv } from "@/lib/supabase";
import { tabularUploadAccept } from "@/lib/tabular-file";
import {
  defaultUploadDrafts,
  isWizardReadyToQueue,
  prepareWorkbookUpload,
  updateUploadMapping,
  uploadKinds,
  type UploadAnalysis,
  type UploadKind,
} from "@/lib/upload-flow";

type IntakeFileStatus = "analyzing" | "mapped" | "unmatched";

type IntakeFileRecord = {
  fileName: string;
  id: number;
  matchedKinds: UploadKind[];
  status: IntakeFileStatus;
};

type NewRunWizardProps = {
  initialOrganizationContext?: OrganizationContext | null;
};

const defaultQueueMessage =
  "Add sales, inventory, and item master. Inbound can stay blank when there are no open orders.";

function getRiskModeButtonClassName(isActive: boolean) {
  return isActive
    ? "rounded-[10px] border border-[color:rgba(20,56,72,0.14)] bg-[color:var(--dock-soft)] px-3 py-2.5 text-sm font-medium text-[color:var(--dock)]"
    : "rounded-[10px] border border-[color:var(--line-soft)] bg-[rgba(255,255,255,0.92)] px-3 py-2.5 text-sm text-[color:var(--ink-soft)]";
}

export function NewRunWizard({ initialOrganizationContext }: NewRunWizardProps = {}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [drafts, setDrafts] = useState(defaultUploadDrafts);
  const [intakeFiles, setIntakeFiles] = useState<IntakeFileRecord[]>([]);
  const [organizationContext, setOrganizationContext] = useState<
    OrganizationContext | null | undefined
  >(initialOrganizationContext ?? (hasSupabaseEnv ? undefined : null));
  const [supplierName, setSupplierName] = useState(suppliers[0]);
  const [cashBudgetInput, setCashBudgetInput] = useState("180");
  const [reviewPeriodDaysInput, setReviewPeriodDaysInput] = useState("14");
  const [defaultLeadTimeDaysInput, setDefaultLeadTimeDaysInput] = useState("14");
  const [targetServiceLevelInput, setTargetServiceLevelInput] = useState("95%");
  const [riskMode, setRiskMode] = useState<RiskMode>("aggressive");
  const [isQueueing, setIsQueueing] = useState(false);
  const [queueMessage, setQueueMessage] = useState(defaultQueueMessage);
  const intakeFileIds = useRef(0);
  const intakeGeneration = useRef(0);

  useEffect(() => {
    if (initialOrganizationContext !== undefined) {
      setOrganizationContext(initialOrganizationContext);
      return;
    }

    setOrganizationContext(readOrganizationContext());
  }, [initialOrganizationContext]);

  async function handleFileBatchSelection(fileList: FileList | null) {
    const files = Array.from(fileList ?? []);
    if (files.length === 0) {
      return;
    }

    for (const file of files) {
      void handleBatchFile(file);
    }
  }

  async function handleBatchFile(file: File) {
    const intakeFileId = intakeFileIds.current + 1;
    intakeFileIds.current = intakeFileId;
    const generation = intakeGeneration.current;

    setIntakeFiles((currentFiles) => [
      ...currentFiles,
      {
        fileName: file.name,
        id: intakeFileId,
        matchedKinds: [],
        status: "analyzing",
      },
    ]);

    let preparedUploads: Partial<
      Record<
        UploadKind,
        {
          analysis: UploadAnalysis;
          normalizedContent: string;
        }
      >
    > = {};
    let analysisErrorMessage: string | null = null;

    try {
      const result = await prepareWorkbookUpload(file);
      preparedUploads = result.preparedUploads;
    } catch (error) {
      analysisErrorMessage =
        error instanceof Error ? error.message : "LLM upload inference failed.";
    }

    if (generation !== intakeGeneration.current) {
      return;
    }

    const resolvedKinds = Object.keys(preparedUploads) as UploadKind[];

    setIntakeFiles((currentFiles) =>
      currentFiles.map((intakeFile) =>
        intakeFile.id === intakeFileId
          ? {
              ...intakeFile,
              matchedKinds: resolvedKinds,
              status: resolvedKinds.length > 0 ? "mapped" : "unmatched",
            }
          : intakeFile,
      ),
    );

    if (analysisErrorMessage) {
      setQueueMessage(analysisErrorMessage);
      return;
    }

    if (resolvedKinds.length === 0) {
      setQueueMessage(
        `No input matched ${file.name} yet. Add another file or map the columns below.`,
      );
      return;
    }

    setDrafts((currentDrafts) =>
      resolvedKinds.reduce(
        (nextDrafts, resolvedKind) => ({
          ...nextDrafts,
          [resolvedKind]: {
            analysis: preparedUploads[resolvedKind]?.analysis ?? null,
            content: preparedUploads[resolvedKind]?.normalizedContent ?? null,
            fileName: file.name,
          },
        }),
        { ...currentDrafts },
      ),
    );

    if (resolvedKinds.length === 1) {
      setQueueMessage(`We matched ${file.name} to ${getUploadLabel(resolvedKinds[0])}.`);
      return;
    }

    setQueueMessage(
      `We matched ${file.name} to ${resolvedKinds.length} planner inputs. Check the mappings before you queue.`,
    );
  }

  function handleMappingChange(
    kind: UploadKind,
    analysis: UploadAnalysis,
    requiredColumn: string,
    header: string,
  ) {
    setDrafts((currentDrafts) => ({
      ...currentDrafts,
      [kind]: {
        ...currentDrafts[kind],
        analysis: updateUploadMapping(kind, analysis, requiredColumn, header),
      },
    }));
  }

  function handleClearIntake() {
    intakeGeneration.current += 1;
    setDrafts(defaultUploadDrafts());
    setIntakeFiles([]);
    setQueueMessage(defaultQueueMessage);
  }

  async function handleQueueRun() {
    if (!canQueue) {
      return;
    }

    setIsQueueing(true);

    try {
      const result = await queueRunPacket({
        cashBudgetInput,
        createdByEmail: organizationContext?.userEmail,
        createdByUserId: organizationContext?.userId,
        defaultLeadTimeDaysInput,
        drafts,
        organizationId: organizationContext?.orgId,
        reviewPeriodDaysInput,
        riskMode,
        supplierName,
        targetServiceLevelInput,
      });

      setQueueMessage(result.message);
      router.push(`/runs?createdRunId=${result.run.id}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "We couldn't queue this run yet.";
      setQueueMessage(message);
    } finally {
      setIsQueueing(false);
    }
  }

  const requiredUploadCount = uploadKinds.filter((upload) => upload.kind !== "inbound").length;
  const requiredValidatedUploadCount = uploadKinds.filter(
    (upload) => upload.kind !== "inbound" && drafts[upload.kind].analysis?.isReady,
  ).length;
  const inboundStatusMessage =
    drafts.inbound.fileName === "No inbound file"
      ? "No inbound file; using zero open inbound."
      : drafts.inbound.analysis?.isReady
        ? `${drafts.inbound.fileName} matched.`
        : "Inbound can stay blank when there are no open orders.";
  const intakeFileCount = intakeFiles.length;
  const isAnalyzingAnyUpload = intakeFiles.some((intakeFile) => intakeFile.status === "analyzing");
  const hasResolvedOrganizationContext = !hasSupabaseEnv || organizationContext !== undefined;
  const hasActiveOrganizationContext = !hasSupabaseEnv || Boolean(organizationContext);
  const canQueue =
    isWizardReadyToQueue(drafts) &&
    hasResolvedOrganizationContext &&
    hasActiveOrganizationContext &&
    !isAnalyzingAnyUpload;
  const readinessMessage = !hasResolvedOrganizationContext
    ? "Loading workspace details."
      : !hasActiveOrganizationContext
        ? "Create the workspace first, then queue the run."
      : isAnalyzingAnyUpload
        ? "Reading the files and matching them to planner inputs."
        : queueMessage;

  return (
    <div className="space-y-5">
      <header className="rounded-[10px] border border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] p-4 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-end">
          <div className="min-w-0">
            <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-[color:var(--ink-soft)]">
              Queue run
            </p>
            <h2 className="mt-2 text-[1.65rem] font-semibold tracking-tight text-balance text-[color:var(--ink)]">
              Queue a supplier run
            </h2>
            <p className="mt-2 max-w-[68ch] text-base/7 text-pretty text-[color:var(--ink-soft)] sm:text-sm/6">
              Add sales, inventory, and item master from one workbook or separate exports.
              Inbound is optional and defaults to zero open orders.
            </p>
          </div>

          <div className="grid grid-cols-3 divide-x divide-[color:var(--line-soft)] rounded-[8px] border border-[color:var(--line-soft)] bg-[color:var(--panel-muted)]">
            <div className="px-3 py-3">
              <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-[color:var(--ink-soft)]">
                Required
              </p>
              <p className="mt-1 text-lg font-semibold text-[color:var(--ink)]">
                {requiredValidatedUploadCount}/{requiredUploadCount}
              </p>
            </div>
            <div className="px-3 py-3">
              <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-[color:var(--ink-soft)]">
                Files
              </p>
              <p className="mt-1 text-lg font-semibold text-[color:var(--ink)]">
                {intakeFileCount}
              </p>
            </div>
            <div className="px-3 py-3">
              <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-[color:var(--ink-soft)]">
                Inbound
              </p>
              <p className="mt-1 truncate text-sm font-medium text-[color:var(--dock)]">
                {drafts.inbound.fileName === "No inbound file" ? "Empty" : "Loaded"}
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
        <section
          data-testid="run-data-shell"
          className="min-w-0 rounded-[10px] border border-[color:var(--line-soft)] bg-[color:var(--panel-strong)]"
        >
          <div className="flex flex-col gap-4 border-b border-[color:var(--line-soft)] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h3 className="text-xl font-semibold tracking-tight text-balance text-[color:var(--ink)]">
                Source data
              </h3>
              <p className="mt-1 max-w-[72ch] text-base/7 text-pretty text-[color:var(--ink-soft)] sm:text-sm/6">
                Upload a workbook or raw exports. Stow classifies the inputs, shows what matched,
                and only asks for mapping when a required column is unclear.
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
              <Button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="whitespace-nowrap"
              >
                Add files
              </Button>
              <input
                id="planning-files"
                ref={fileInputRef}
                type="file"
                name="planning-files"
                multiple
                accept={tabularUploadAccept}
                className="hidden"
                onChange={(event) => {
                  void handleFileBatchSelection(event.target.files);
                  event.currentTarget.value = "";
                }}
              />
              <Button type="button" onClick={handleClearIntake} variant="secondary">
                Clear
              </Button>
            </div>
          </div>

          <div className="border-b border-[color:var(--line-soft)] px-4 py-3 sm:px-5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-[color:var(--ink-soft)]">
                Added files
              </p>
              <p className="text-base/7 text-[color:var(--ink-soft)] sm:text-sm/6">
                {formatFileCount(intakeFileCount)}. CSV, TSV, XLSX, XLS, and ODS are accepted.
              </p>
            </div>
            <div
              data-testid="source-files-shell"
              className="mt-3 divide-y divide-[color:var(--line-soft)] border-t border-[color:var(--line-soft)]"
            >
              {intakeFiles.length === 0 ? (
                <div className="py-3 text-base/7 text-[color:var(--ink-soft)] sm:text-sm/6">
                  No files added yet.
                </div>
              ) : (
                intakeFiles.map((intakeFile) => (
                  <article
                    key={intakeFile.id}
                    className="grid gap-2 py-3 md:grid-cols-[minmax(0,1fr)_120px]"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-base font-medium text-[color:var(--ink)] sm:text-sm">
                        {intakeFile.fileName}
                      </p>
                      <p className="mt-1 text-base/7 text-[color:var(--ink-soft)] sm:text-sm/6">
                        {buildMatchedKindsSummary(intakeFile.matchedKinds)}
                      </p>
                    </div>
                    <span
                      className={`h-fit justify-self-start rounded-full border px-2.5 py-1 font-mono text-[0.6875rem] uppercase tracking-wide md:justify-self-end ${getIntakeStatusClass(intakeFile.status)}`}
                    >
                      {getIntakeStatusLabel(intakeFile.status)}
                    </span>
                  </article>
                ))
              )}
            </div>
          </div>

          <div className="px-4 py-4 sm:px-5 sm:py-5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-[color:var(--ink-soft)]">
                  Input checklist
                </p>
                <h3 className="mt-1 text-xl font-semibold tracking-tight text-balance text-[color:var(--ink)]">
                  Required inputs first
                </h3>
              </div>
              <p className="text-base/7 text-[color:var(--ink-soft)] sm:text-sm/6">
                Blank inbound is already accounted for.
              </p>
            </div>

            <div
              data-testid="detected-inputs-shell"
              className="mt-4 divide-y divide-[color:var(--line-soft)] border-y border-[color:var(--line-soft)]"
            >
              {uploadKinds.map((upload) => {
                const draft = drafts[upload.kind];
                const analysis = draft.analysis;
                const isSyntheticInbound =
                  upload.kind === "inbound" && draft.fileName === "No inbound file";
                const statusLabel = isSyntheticInbound
                  ? "Optional empty"
                  : analysis
                    ? analysis.mappingSource === "llm"
                      ? analysis.isReady
                        ? "AI mapped"
                        : "AI draft"
                      : analysis.isReady
                        ? "Ready"
                        : "Needs mapping"
                    : "Missing";
                const mappingSourceCopy =
                  analysis?.mappingSource === "llm"
                    ? "Matched from the headers and sample rows."
                    : analysis?.mappingSource === "manual"
                      ? "Adjusted manually."
                      : analysis?.missingRequiredColumns.length
                        ? "Missing required column mapping."
                        : "Matched from common column names.";
                const sourceCopy = isSyntheticInbound
                  ? "No open inbound"
                  : draft.fileName ?? "Not detected";
                const rowCountCopy = analysis
                  ? `${analysis.rowCount} ${analysis.rowCount === 1 ? "row" : "rows"}`
                  : "Waiting";

                return (
                  <article key={upload.kind} className="py-4">
                    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_150px_150px] lg:items-start">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-base font-semibold text-[color:var(--ink)] sm:text-sm">
                            {upload.label}
                          </h4>
                          {upload.kind === "inbound" ? (
                            <span className="rounded-full border border-[color:var(--line-soft)] px-2 py-0.5 font-mono text-[0.6875rem] uppercase tracking-wide text-[color:var(--ink-soft)]">
                              Optional
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 max-w-[64ch] text-base/7 text-[color:var(--ink-soft)] sm:text-sm/6">
                          {upload.note}
                        </p>
                        {!analysis ? (
                          <p className="mt-2 text-base/7 text-[color:var(--ink-soft)] sm:text-sm/6">
                            Add an export or workbook sheet for this input.
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-[color:var(--ink-soft)]">
                          Status
                        </p>
                        <span
                          className={`mt-1 inline-flex rounded-full border px-2.5 py-1 font-mono text-[0.6875rem] uppercase tracking-wide ${getInputStatusClass(statusLabel)}`}
                        >
                          {statusLabel}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-[color:var(--ink-soft)]">
                          Source
                        </p>
                        <p className="mt-1 break-words text-base font-medium text-[color:var(--ink)] sm:text-sm">
                          {sourceCopy}
                        </p>
                        <p className="mt-1 text-base/7 text-[color:var(--ink-soft)] sm:text-sm/6">
                          {rowCountCopy}
                        </p>
                      </div>
                    </div>

                    {analysis && !isSyntheticInbound ? (
                      <div className="mt-4 rounded-[8px] border border-[color:var(--line-soft)] bg-[color:var(--panel-muted)] p-3 sm:p-4">
                        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(240px,0.8fr)]">
                          <div className="min-w-0">
                            <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-[color:var(--ink-soft)]">
                              Detected headers
                            </p>
                            <p className="mt-1 break-words text-base/7 text-[color:var(--ink)] sm:text-sm/6">
                              {analysis.headers.join(", ")}
                            </p>
                            <p className="mt-2 text-base/7 text-[color:var(--ink-soft)] sm:text-sm/6">
                              {analysis.mappingNotes ?? mappingSourceCopy}
                            </p>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            {upload.requiredColumns.map((requiredColumn) => (
                              <div key={requiredColumn} className="space-y-1">
                                <label
                                  htmlFor={`${upload.kind}-${requiredColumn}`}
                                  className="font-mono text-[0.6875rem] uppercase tracking-wide text-[color:var(--ink-soft)]"
                                >
                                  {requiredColumn}
                                </label>
                                <Select
                                  id={`${upload.kind}-${requiredColumn}`}
                                  name={`${upload.kind}-${requiredColumn}`}
                                  value={analysis.columnMapping[requiredColumn] ?? ""}
                                  onChange={(event) =>
                                    handleMappingChange(
                                      upload.kind,
                                      analysis,
                                      requiredColumn,
                                      event.target.value,
                                    )
                                  }
                                >
                                  <option value="">Select column</option>
                                  {analysis.headers.map((header) => (
                                    <option key={header} value={header}>
                                      {header}
                                    </option>
                                  ))}
                                </Select>
                              </div>
                            ))}
                          </div>
                        </div>

                        {analysis.missingRequiredColumns.length ? (
                          <p className="mt-3 text-base/7 text-[color:var(--danger)] sm:text-sm/6">
                            Missing required columns: {analysis.missingRequiredColumns.join(", ")}
                          </p>
                        ) : (
                          <p className="mt-3 text-base/7 text-[color:var(--sage-deep)] sm:text-sm/6">
                            Required columns are mapped.
                          </p>
                        )}
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <aside
          data-testid="run-settings-rail"
          className="min-w-0 rounded-[10px] border border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] p-4 sm:p-5 xl:sticky xl:top-5"
        >
          <div className="space-y-4">
            <div>
              <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-[color:var(--ink-soft)]">
                Run settings
              </p>
              <h3 className="mt-1 text-xl font-semibold tracking-tight text-balance text-[color:var(--ink)]">
                Supplier and constraints
              </h3>
            </div>

            <div className="rounded-[8px] border border-[color:var(--line-soft)] bg-[color:var(--panel-muted)] p-3 text-base/7 text-[color:var(--ink-soft)] sm:text-sm/6">
              <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-[color:var(--ink-soft)]">
                Workspace
              </p>
              <p className="mt-1 break-normal font-medium [overflow-wrap:anywhere] text-[color:var(--ink)]">
                {organizationContext && organizationContext !== null
                  ? `${organizationContext.orgName} · ${organizationContext.userEmail}`
                  : hasResolvedOrganizationContext
                    ? "No workspace selected yet."
                    : "Loading workspace..."}
              </p>
              <p className="mt-1">
                {organizationContext && organizationContext !== null
                  ? "Queued runs will be saved under this workspace."
                  : !hasResolvedOrganizationContext
                    ? "Checking the active workspace in this browser."
                    : hasSupabaseEnv
                      ? "Set up the workspace before you continue."
                      : "Set up a workspace name in this browser before you continue."}
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="supplier" className="text-base font-medium text-[color:var(--ink)] sm:text-sm">
                Supplier
              </label>
              <Select
                id="supplier"
                name="supplier"
                value={supplierName}
                onChange={(event) => setSupplierName(event.target.value)}
              >
                {suppliers.map((supplier) => (
                  <option key={supplier} value={supplier}>
                    {supplier}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
              <div className="space-y-2">
                <label htmlFor="cash-budget" className="text-base font-medium text-[color:var(--ink)] sm:text-sm">
                  Cash budget
                </label>
                <Input
                  id="cash-budget"
                  name="cash-budget"
                  aria-label="Cash budget"
                  value={cashBudgetInput}
                  onChange={(event) => setCashBudgetInput(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="review-period" className="text-base font-medium text-[color:var(--ink)] sm:text-sm">
                  Review period
                </label>
                <Input
                  id="review-period"
                  name="review-period"
                  value={reviewPeriodDaysInput}
                  onChange={(event) => setReviewPeriodDaysInput(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label
                  htmlFor="default-lead-time"
                  className="text-base font-medium text-[color:var(--ink)] sm:text-sm"
                >
                  Default lead time
                </label>
                <Input
                  id="default-lead-time"
                  name="default-lead-time"
                  aria-label="Default lead time"
                  value={defaultLeadTimeDaysInput}
                  onChange={(event) => setDefaultLeadTimeDaysInput(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label
                  htmlFor="service-level"
                  className="text-base font-medium text-[color:var(--ink)] sm:text-sm"
                >
                  Target service level
                </label>
                <Input
                  id="service-level"
                  name="service-level"
                  aria-label="Target service level"
                  value={targetServiceLevelInput}
                  onChange={(event) => setTargetServiceLevelInput(event.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-base font-medium text-[color:var(--ink)] sm:text-sm">
                Risk mode
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRiskMode("conservative")}
                  className={getRiskModeButtonClassName(riskMode === "conservative")}
                >
                  Conservative
                </button>
                <button
                  type="button"
                  onClick={() => setRiskMode("aggressive")}
                  className={getRiskModeButtonClassName(riskMode === "aggressive")}
                >
                  Aggressive
                </button>
              </div>
            </div>

            <div className="rounded-[8px] border border-[color:var(--line-soft)] bg-[color:var(--panel-muted)] p-3 text-base/7 text-[color:var(--ink-soft)] sm:text-sm/6">
              <p className="font-medium text-[color:var(--ink)]">
                {requiredValidatedUploadCount} of {requiredUploadCount} required inputs matched
              </p>
              <p className="mt-1">{readinessMessage}</p>
              <p className="mt-1">{inboundStatusMessage}</p>
            </div>

            <Button
              type="button"
              disabled={!canQueue || isQueueing}
              onClick={() => void handleQueueRun()}
              className="w-full sm:w-full"
            >
              {isQueueing ? "Queueing run..." : "Queue run"}
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}

function formatFileCount(count: number): string {
  return count === 1 ? "1 file loaded" : `${count} files loaded`;
}

function getUploadLabel(kind: UploadKind): string {
  return uploadKinds.find((upload) => upload.kind === kind)?.label ?? kind;
}

function buildMatchedKindsSummary(kinds: UploadKind[]): string {
  if (kinds.length === 0) {
    return "No planner input matched yet.";
  }

  if (kinds.length === 1) {
    return `Matched to ${getUploadLabel(kinds[0])}.`;
  }

  return `Matched to ${kinds.map((kind) => getUploadLabel(kind)).join(", ")}.`;
}

function getIntakeStatusLabel(status: IntakeFileStatus): string {
  if (status === "analyzing") {
    return "Scanning";
  }
  if (status === "mapped") {
    return "Matched";
  }
  return "No match";
}

function getIntakeStatusClass(status: IntakeFileStatus): string {
  if (status === "analyzing") {
    return "border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] text-[color:var(--ink-soft)]";
  }
  if (status === "mapped") {
    return "border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] text-[color:var(--dock)]";
  }
  return "border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] text-[color:var(--danger)]";
}

function getInputStatusClass(status: string): string {
  if (status === "Ready" || status === "AI mapped") {
    return "border-[color:rgba(23,118,101,0.2)] bg-[color:var(--dock-soft)] text-[color:var(--dock)]";
  }

  if (status === "Optional empty") {
    return "border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] text-[color:var(--ink-soft)]";
  }

  if (status === "Needs mapping" || status === "AI draft") {
    return "border-[color:rgba(168,102,37,0.22)] bg-[color:rgba(168,102,37,0.08)] text-[color:#8a531f]";
  }

  return "border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] text-[color:var(--ink-soft)]";
}
