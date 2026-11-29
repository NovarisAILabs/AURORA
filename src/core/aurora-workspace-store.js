const STORAGE_KEY = "aurora-shared-workspace-v1";
const MAX_PROJECTS = 30;
const MAX_FILES = 250;
const MAX_FILE_CHARS = 300000;
const MAX_HISTORY = 30;
const MAX_ACTIVITY = 60;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}
function makeId(prefix, now) {
  return prefix + "-" + Number(now()).toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}
function cleanName(value, max = 100) {
  return String(value || "").trim().replace(/[\u0000-\u001f]/g, "").slice(0, max);
}
function safePath(value) {
  const path = String(value || "").trim().replace(/\\/g, "/").replace(/^\/+/, "");
  if (!path || path.length > 180 || path.split("/").some(part => !part || part === "." || part === "..")) {
    throw new Error("Use a valid project-relative file path.");
  }
  return path;
}
function inferLanguage(path) {
  const ext = path.split(".").pop().toLowerCase();
  return ({ js: "javascript", jsx: "jsx", ts: "typescript", tsx: "tsx", css: "css", html: "html", json: "json", md: "markdown", py: "python", svg: "xml", yml: "yaml", yaml: "yaml" })[ext] || "text";
}
function defaultState(now) {
  const timestamp = new Date(now()).toISOString();
  const projectId = "aurora-starter";
  return {
    version: 1,
    activeProjectId: projectId,
    projects: [{
      id: projectId,
      name: "My AURORA Project",
      description: "A shared place for project files, drafts and working artifacts.",
      createdAt: timestamp,
      updatedAt: timestamp,
      files: [
        { id: "readme", path: "README.md", language: "markdown", content: "# My AURORA Project\n\nStart planning, writing and building here.\n", createdAt: timestamp, updatedAt: timestamp },
        { id: "index", path: "index.html", language: "html", content: "<!doctype html>\n<html>\n  <head><meta charset=\"utf-8\"><title>AURORA Preview</title></head>\n  <body><main><h1>Your project starts here</h1><p>Edit this file in the workspace.</p></main></body>\n</html>\n", createdAt: timestamp, updatedAt: timestamp }
      ],
      history: [],
      activity: [{ id: "activity-start", type: "project.created", message: "Starter project created.", createdAt: timestamp }]
    }]
  };
}

function createAuroraWorkspaceStore({ storage = globalThis.localStorage, now = () => Date.now() } = {}) {
  let memoryState = null;
  let ownerKey = "guest";
  const listeners = new Set();
  const currentStorageKey = () => STORAGE_KEY + ":" + ownerKey;

  function read() {
    if (storage?.getItem) {
      try {
        const parsed = JSON.parse(storage.getItem(currentStorageKey()) || "null");
        if (parsed?.version === 1 && Array.isArray(parsed.projects) && parsed.projects.length <= MAX_PROJECTS) return parsed;
      } catch { /* corrupted local data fails closed to a fresh workspace */ }
    }
    return memoryState || defaultState(now);
  }
  function notify(state) {
    const snapshot = clone(state);
    for (const listener of listeners) {
      try { listener(snapshot); } catch { /* one listener must not block others */ }
    }
  }
  function write(state) {
    memoryState = clone(state);
    if (storage?.setItem) {
      try { storage.setItem(currentStorageKey(), JSON.stringify(state)); }
      catch { throw new Error("Workspace storage is unavailable or full. Export your work before continuing."); }
    }
    notify(state);
    return clone(state);
  }
  function ensure() {
    let state = read();
    if (!state.projects?.length) state = defaultState(now);
    if (!state.projects.some(project => project.id === state.activeProjectId)) state.activeProjectId = state.projects[0].id;
    if (!memoryState && !storage?.getItem?.(currentStorageKey())) write(state);
    return state;
  }
  function getState() { return clone(ensure()); }
  function listProjects() { return clone(ensure().projects).map(({ id, name, description, createdAt, updatedAt, files }) => ({ id, name, description, createdAt, updatedAt, fileCount: files.length })); }
  function getProject(id) {
    const state = ensure();
    const project = state.projects.find(item => item.id === String(id || state.activeProjectId));
    return project ? clone(project) : null;
  }
  function getActiveProject() {
    const state = ensure();
    return getProject(state.activeProjectId);
  }
  function createProject(input = {}) {
    const state = ensure();
    if (state.projects.length >= MAX_PROJECTS) throw new Error("Project limit reached.");
    const name = cleanName(input.name, 80);
    if (!name) throw new Error("A project name is required.");
    const timestamp = new Date(now()).toISOString();
    const id = makeId("project", now);
    const project = {
      id, name, description: cleanName(input.description, 500), createdAt: timestamp, updatedAt: timestamp,
      files: [{ id: makeId("file", now), path: "README.md", language: "markdown", content: "# " + name + "\n\nProject notes and next steps.\n", createdAt: timestamp, updatedAt: timestamp }],
      history: [], activity: []
    };
    state.projects.push(project);
    state.activeProjectId = id;
    project.activity.push({ id: makeId("activity", now), type: "project.created", message: "Created project " + name + ".", createdAt: timestamp });
    write(state);
    return clone(project);
  }
  function setActiveProject(id) {
    const state = ensure();
    if (!state.projects.some(project => project.id === id)) throw new Error("Project not found.");
    state.activeProjectId = id;
    write(state);
    return getActiveProject();
  }
  function addActivity(projectId, message, type = "workspace.activity") {
    const state = ensure();
    const project = state.projects.find(item => item.id === projectId);
    if (!project) throw new Error("Project not found.");
    project.activity.unshift({ id: makeId("activity", now), type: cleanName(type, 80), message: cleanName(message, 300), createdAt: new Date(now()).toISOString() });
    project.activity = project.activity.slice(0, MAX_ACTIVITY);
    project.updatedAt = new Date(now()).toISOString();
    write(state);
    return clone(project.activity[0]);
  }
  function createFile(projectId, path, content = "") {
    const state = ensure();
    const project = state.projects.find(item => item.id === projectId);
    if (!project) throw new Error("Project not found.");
    if (project.files.length >= MAX_FILES) throw new Error("Project file limit reached.");
    const safe = safePath(path);
    if (project.files.some(file => file.path.toLowerCase() === safe.toLowerCase())) throw new Error("A file with that path already exists.");
    const text = String(content);
    if (text.length > MAX_FILE_CHARS) throw new Error("File is too large for the local workspace.");
    const timestamp = new Date(now()).toISOString();
    const file = { id: makeId("file", now), path: safe, language: inferLanguage(safe), content: text, createdAt: timestamp, updatedAt: timestamp };
    project.files.push(file);
    project.updatedAt = timestamp;
    project.activity.unshift({ id: makeId("activity", now), type: "file.created", message: "Created " + safe + ".", createdAt: timestamp });
    project.activity = project.activity.slice(0, MAX_ACTIVITY);
    write(state);
    return clone(file);
  }
  function updateFile(projectId, fileId, content) {
    const state = ensure();
    const project = state.projects.find(item => item.id === projectId);
    if (!project) throw new Error("Project not found.");
    const file = project.files.find(item => item.id === fileId);
    if (!file) throw new Error("File not found.");
    const text = String(content);
    if (text.length > MAX_FILE_CHARS) throw new Error("File is too large for the local workspace.");
    if (text === file.content) return clone(file);
    const timestamp = new Date(now()).toISOString();
    project.history.unshift({ id: makeId("revision", now), fileId, path: file.path, content: file.content, savedAt: timestamp });
    project.history = project.history.slice(0, MAX_HISTORY);
    file.content = text;
    file.updatedAt = timestamp;
    project.updatedAt = timestamp;
    project.activity.unshift({ id: makeId("activity", now), type: "file.updated", message: "Updated " + file.path + ".", createdAt: timestamp });
    project.activity = project.activity.slice(0, MAX_ACTIVITY);
    write(state);
    return clone(file);
  }
  function deleteFile(projectId, fileId) {
    const state = ensure();
    const project = state.projects.find(item => item.id === projectId);
    if (!project) throw new Error("Project not found.");
    const file = project.files.find(item => item.id === fileId);
    if (!file) return false;
    project.files = project.files.filter(item => item.id !== fileId);
    project.updatedAt = new Date(now()).toISOString();
    project.activity.unshift({ id: makeId("activity", now), type: "file.deleted", message: "Deleted " + file.path + ".", createdAt: project.updatedAt });
    project.activity = project.activity.slice(0, MAX_ACTIVITY);
    write(state);
    return true;
  }
  function restoreRevision(projectId, revisionId) {
    const state = ensure();
    const project = state.projects.find(item => item.id === projectId);
    if (!project) throw new Error("Project not found.");
    const revision = project.history.find(item => item.id === revisionId);
    if (!revision) throw new Error("Revision not found.");
    const file = project.files.find(item => item.id === revision.fileId);
    if (!file) throw new Error("The original file no longer exists.");
    const timestamp = new Date(now()).toISOString();
    project.history.unshift({ id: makeId("revision", now), fileId: file.id, path: file.path, content: file.content, savedAt: timestamp });
    file.content = revision.content;
    file.updatedAt = timestamp;
    project.history = project.history.slice(0, MAX_HISTORY);
    project.updatedAt = timestamp;
    project.activity.unshift({ id: makeId("activity", now), type: "file.restored", message: "Restored a previous version of " + file.path + ".", createdAt: timestamp });
    project.activity = project.activity.slice(0, MAX_ACTIVITY);
    write(state);
    return clone(file);
  }
  function setOwner(ownerId) {
    const next = String(ownerId || "guest").trim().toLowerCase();
    if (!/^[a-z0-9_-]{1,128}$/.test(next)) throw new Error("Workspace owner ID is invalid.");
    if (next === ownerKey) return getState();
    ownerKey = next;
    memoryState = null;
    const state = ensure();
    notify(state);
    return clone(state);
  }
  function subscribe(listener) {
    if (typeof listener !== "function") throw new Error("A workspace listener is required.");
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
  return Object.freeze({ getState, listProjects, getProject, getActiveProject, createProject, setActiveProject, setOwner, createFile, updateFile, deleteFile, addActivity, restoreRevision, subscribe });
}

export { createAuroraWorkspaceStore, STORAGE_KEY as AURORA_WORKSPACE_STORAGE_KEY };
