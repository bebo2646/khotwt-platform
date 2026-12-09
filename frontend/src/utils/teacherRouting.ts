// When teachers.billing_model exists, return '/teacher/dashboard' for commission
// and '/teacher/plans' for subscription.
export function postApprovalPath(_user?: { role?: string } | null): string {
  return '/teacher/plans'
}
