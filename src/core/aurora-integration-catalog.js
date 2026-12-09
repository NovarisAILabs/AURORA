/**
 * AURORA integration directory.
 * This is a capability/readiness catalogue, not a claim that every provider is connected.
 * Provider adapters must be registered and tested before a connection can be offered.
 */
const INTEGRATION_CATALOG = Object.freeze([
  { id: "aurora.supabase", name: "AURORA Cloud", category: "Cloud & data", description: "Account-scoped memory and environment sync.", useCases: ["Saved agent memory", "Environment and mission records"], permissionGroups: ["Account identity", "Approved AURORA records"], setupNote: "Apply the AURORA environment-records migration in Supabase before environment sync can work." },
  { id: "google.workspace", name: "Google Workspace", category: "Productivity", description: "Calendar, email, contacts and Drive workflows.", useCases: ["Schedule coordination", "Document and file workflows"], permissionGroups: ["Calendar", "Gmail", "Drive", "Contacts"], setupNote: "Per-user Google OAuth is available. Drive search/read and text-file creation plus Calendar event read/create/update/delete actions are registered in the shared Action Engine; write actions require approval." },
  { id: "microsoft.365", name: "Microsoft 365", category: "Productivity", description: "Outlook, Calendar, OneDrive and Teams workflows.", useCases: ["Meetings and mail", "Shared files and team coordination"], permissionGroups: ["Mail", "Calendars", "Files", "Teams"], setupNote: "A verified Microsoft identity adapter is not installed yet." },
  { id: "slack", name: "Slack", category: "Team collaboration", description: "Team messages, channels and approved workflow updates.", useCases: ["Team coordination", "Support handoffs"], permissionGroups: ["Channels", "Messages", "Users"], setupNote: "A verified Slack OAuth adapter is not installed yet." },
  { id: "notion", name: "Notion", category: "Knowledge & projects", description: "Pages, databases and project knowledge.", useCases: ["Knowledge bases", "Project tracking"], permissionGroups: ["Pages", "Databases"], setupNote: "A verified Notion integration adapter is not installed yet." },
  { id: "cloudflare", name: "Cloudflare", category: "Hosting & deployment", description: "Cloudflare Pages and Workers hosting, preview builds and production deployments.", useCases: ["Publish web apps", "Preview deployments", "Worker releases"], permissionGroups: ["Pages projects", "Workers scripts", "Deployment environments"], setupNote: "A scoped Cloudflare account adapter and project-specific deployment approval flow are not installed yet." },
  { id: "github", name: "GitHub", category: "Development", description: "Repositories, issues, pull requests and project automation.", useCases: ["Code review", "Issue triage", "Release coordination"], permissionGroups: ["Repositories", "Issues", "Pull requests"], setupNote: "A scoped GitHub provider adapter must be registered before AURORA can act through a user's GitHub account." },
  { id: "hubspot", name: "HubSpot", category: "Sales & CRM", description: "Customer records, deals and approved follow-ups.", useCases: ["CRM updates", "Sales pipeline reporting"], permissionGroups: ["Contacts", "Companies", "Deals"], setupNote: "A verified HubSpot OAuth adapter is not installed yet." },
  { id: "salesforce", name: "Salesforce", category: "Sales & CRM", description: "Customer relationship and service workflows.", useCases: ["Account research", "Case summaries"], permissionGroups: ["Accounts", "Contacts", "Cases"], setupNote: "A verified Salesforce OAuth adapter is not installed yet." },
  { id: "shopify", name: "Shopify", category: "Commerce & inventory", description: "Store operations, product catalogue and order visibility.", useCases: ["Product operations", "Order reporting"], permissionGroups: ["Products", "Orders", "Inventory"], setupNote: "A verified Shopify adapter is not installed yet." },
  { id: "quickbooks", name: "QuickBooks", category: "Finance operations", description: "Accounting records and finance administration.", useCases: ["Invoice preparation", "Bookkeeping summaries"], permissionGroups: ["Invoices", "Customers", "Reports"], setupNote: "A verified accounting adapter is not installed yet; financial actions will require explicit review." },
  { id: "stripe", name: "Stripe", category: "Payments", description: "Payment and billing operations with strict approval gates.", useCases: ["Payment status", "Billing reports"], permissionGroups: ["Payments", "Customers", "Subscriptions"], setupNote: "A verified Stripe adapter is not installed yet; money movement must always require human approval." },
  { id: "dropbox", name: "Dropbox", category: "Files & storage", description: "Approved file discovery and document workflows.", useCases: ["File search", "Document handoffs"], permissionGroups: ["Files", "Folders"], setupNote: "A verified Dropbox OAuth adapter is not installed yet." }
]);
function getAuroraIntegrationCatalog({ connected = [], adapterStatus = () => false } = {}) {
  const connectedById = new Map((Array.isArray(connected) ? connected : []).filter(item => item?.status === "connected").map(item => [item.id, item]));
  return INTEGRATION_CATALOG.map(item => {
    const connection = connectedById.get(item.id);
    const adapterAvailable = Boolean(adapterStatus(item.id));
    return Object.freeze({
      ...item,
      status: connection ? "connected" : adapterAvailable ? "adapter_ready" : "adapter_needed",
      statusLabel: connection ? "Connected" : adapterAvailable ? "Adapter ready · setup required" : "Adapter not installed",
      accountLabel: connection?.accountLabel || "",
      canConnect: adapterAvailable && !connection
    });
  });
}
export { INTEGRATION_CATALOG, getAuroraIntegrationCatalog };
