// Who may use the admin dashboard: admin accounts, and students given the
// Admin staff role (server: isAdmin in middleware/authMiddleware.js).
export const isAdminUser = (user) => user?.role === 'admin' || Boolean(user?.staffRoles?.includes('admin'));

// A student using the dashboard through the Admin staff role.
export const isStaffAdmin = (user) => user?.role !== 'admin' && Boolean(user?.staffRoles?.includes('admin'));
