export const ADMIN_NAV=[{to:"/super-admin",label:"Corporate Admin"},{to:"/super-admin/admins",label:"Administrator Access"},{to:"/super-admin/support",label:"Support Tickets"},{to:"/super-admin/sales-team",label:"DealerIQ Sales Team"},{to:"/sales",label:"Internal Sales CRM"},{to:"/super-admin/website-chat",label:"Website Chat Analytics"},{to:"/super-admin/renquest",label:"Command Center"},{to:"/super-admin/independent-base",label:"Independent Base preview"},{to:"/policies",label:"Policy review"}];
export function grantMessage(status:string){
  switch(status){case "granted":return "Administrator access granted.";case "already_admin":return "That person is already an administrator.";case "no_verified_account":return "No verified account uses that email. Create an invite link instead.";default:return "Unexpected result.";}
}
export function claimMessage(status:string){
  switch(status){case "granted":return "You're now a platform administrator.";case "wrong_account":return "This invitation belongs to a different email. Sign in with the invited email.";case "unverified_email":return "Verify your email address first, then open the link again.";case "invalid_or_expired":return "This invitation is invalid, already used, cancelled or expired.";default:return "Unexpected result.";}
}
