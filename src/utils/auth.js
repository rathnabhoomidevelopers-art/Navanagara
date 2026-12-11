// Role helpers.
// The role is decided by the page the user is on (/superadmin/... = SuperAdmin,
// anything else = Admin), NOT by which tokens happen to be in localStorage.
// Both tokens can exist in the same browser (e.g. SuperAdmin logged in earlier
// and never signed out), which previously made Admin pages behave as SuperAdmin.

export const isSuperAdminPath = (
  pathname = typeof window !== "undefined" ? window.location.pathname : "",
) => pathname.toLowerCase().startsWith("/superadmin");

// Token for the role of the current page
export const getAuthToken = (pathname) =>
  isSuperAdminPath(pathname)
    ? localStorage.getItem("superAdminToken")
    : localStorage.getItem("adminToken");