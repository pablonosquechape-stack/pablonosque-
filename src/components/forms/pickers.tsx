"use client";
import * as React from "react";
import type { PickerOptions } from "@/lib/data";
import { Field, Select } from "@/components/ui";
import { FieldError } from "@/components/client/forms";

/** Selects en cascada Cliente → Proyecto → (opcional) Trabajo */
export function ClientProjectJobPicker({
  options,
  defaultClientId,
  defaultProjectId,
  defaultJobId,
  withJob,
  requireProject,
  requireClient = true,
  names = { client: "clientId", project: "projectId", job: "jobId" },
  onJobChange,
  className = "grid gap-3 sm:grid-cols-3",
}: {
  options: PickerOptions;
  defaultClientId?: string | null;
  defaultProjectId?: string | null;
  defaultJobId?: string | null;
  withJob?: boolean;
  requireProject?: boolean;
  requireClient?: boolean;
  names?: { client: string; project: string; job: string };
  onJobChange?: (jobId: string) => void;
  className?: string;
}) {
  const initialJob = options.jobs.find((j) => j.id === defaultJobId);
  const [clientId, setClientId] = React.useState(defaultClientId ?? initialJob?.clientId ?? "");
  const [projectId, setProjectId] = React.useState(defaultProjectId ?? initialJob?.projectId ?? "");
  const [jobId, setJobId] = React.useState(defaultJobId ?? "");
  const client = options.clients.find((c) => c.id === clientId);
  const jobs = options.jobs.filter((j) => j.clientId === clientId && (!projectId || j.projectId === projectId));

  return (
    <div className={className}>
      <Field label={`Cliente${requireClient ? " *" : ""}`}>
        <Select
          name={names.client}
          value={clientId}
          required={requireClient}
          onChange={(e) => {
            setClientId(e.target.value);
            setProjectId("");
            setJobId("");
            onJobChange?.("");
          }}
        >
          <option value="">— Elegir cliente —</option>
          {options.clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <FieldError name={names.client} />
      </Field>
      <Field label={`Proyecto / canal${requireProject ? " *" : ""}`}>
        <Select
          name={names.project}
          value={projectId}
          required={requireProject}
          disabled={!client}
          onChange={(e) => {
            setProjectId(e.target.value);
            setJobId("");
            onJobChange?.("");
          }}
        >
          <option value="">{requireProject ? "— Elegir proyecto —" : "— Todos / sin proyecto —"}</option>
          {client?.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <FieldError name={names.project} />
      </Field>
      {withJob && (
        <Field label="Video o trabajo relacionado">
          <Select
            name={names.job}
            value={jobId}
            disabled={!client}
            onChange={(e) => {
              setJobId(e.target.value);
              const j = options.jobs.find((x) => x.id === e.target.value);
              if (j && !projectId) setProjectId(j.projectId);
              onJobChange?.(e.target.value);
            }}
          >
            <option value="">— Sin trabajo específico —</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.code} · {j.title}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </div>
  );
}
