// =====================================================================
// ENVIRONMENT
// Which copy of the hub this is. The development repository publishes to
// an address containing its own name; everywhere else is treated as live.
// The same code is released to both, so it's decided by the address.
// =====================================================================

export const IS_DEVELOPMENT = window.location.pathname.includes("southern-monitoring-hub-development");
