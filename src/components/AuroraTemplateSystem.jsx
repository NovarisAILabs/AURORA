import React from "react";
import { normalizeAuroraTemplateState, resolveAuroraTemplate } from "../core/aurora-template-registry.js";
import "./AuroraTemplateSystem.css";

function AuroraTemplateSkeleton({ title }) {
  return <section className="aurora-template-state aurora-template-loading" role="status" aria-label={title || "Loading content"}>
    <span className="aurora-template-state-title">{title || "Preparing content"}</span>
    <span className="aurora-template-skeleton-line wide"/>
    <span className="aurora-template-skeleton-line"/>
    <span className="aurora-template-skeleton-line short"/>
  </section>;
}
function AuroraTemplateError({ data }) {
  const message = typeof data?.errorMessage === "string" ? data.errorMessage.slice(0, 280) : "This view could not be prepared.";
  return <section className="aurora-template-state aurora-template-error" role="alert">
    <strong>{typeof data?.title === "string" ? data.title : "Content unavailable"}</strong>
    <p>{message}</p>
    <small>The response text remains available as a fallback.</small>
  </section>;
}
function AuroraTemplateEmpty({ data }) {
  const message = typeof data?.emptyMessage === "string" ? data.emptyMessage.slice(0, 200) : "There is no content to display yet.";
  return <section className="aurora-template-state aurora-template-empty" role="status">
    <strong>{typeof data?.title === "string" ? data.title : "Nothing to show yet"}</strong>
    <p>{message}</p>
  </section>;
}
/** Shared lifecycle host used by every registered template. Ready content keeps its existing renderer and styling. */
export function AuroraTemplateHost({ data, children }) {
  const template = resolveAuroraTemplate(data?.type);
  if (!template) return children || null;
  const state = normalizeAuroraTemplateState(data);
  if (state === "loading") return <AuroraTemplateSkeleton title={data?.title}/>;
  if (state === "error") return <AuroraTemplateError data={data}/>;
  if (state === "empty") return <AuroraTemplateEmpty data={data}/>;
  return <div className="aurora-template-host" data-template-id={template.id} data-template-family={template.family}>{children}</div>;
}
export { AuroraTemplateSkeleton, AuroraTemplateError, AuroraTemplateEmpty };
