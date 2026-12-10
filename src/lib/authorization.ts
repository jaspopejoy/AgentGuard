import { createClient } from "@/utils/supabase/server";

export async function hasOrganizationPermission(
  organizationId: string,
  permissionKey: string,
): Promise<boolean> {
  // Reject empty or invalid inputs.
  if (!organizationId.trim() || !permissionKey.trim()) {
    return false;
  }

  const supabase = await createClient();
  
// Step 1: Identify the authenticated user.
const {
  data: { user },
  error: userError,
} = await supabase.auth.getUser();

if (userError || !user){
  return false;
}

//Step 2. Verify active organization membership.
const { data: membership, error: membershipError } = await supabase
  .from("organization_memberships")
  .select("id")
  .eq("organization_id", organizationId)
  .eq("user_id", user.id)
  .eq("status", "active")
  .maybeSingle();

if (membershipError || !membership) {
  return false;
}

// Step 3. Retrieve all roles assigned to this membership
const { data: roleAssignments, error: roleError } = await supabase
  .from("membership_roles")
  .select("organization_role_id")
  .eq("organization_id", organizationId)
  .eq("membership_id", membership.id);

if (roleError || !roleAssignments?.length) {
  return false;
}
    
const roleIds = roleAssignments.map(
    (assignment) => assignment.organization_role_id,
  );

  // Step 4: Retrieve permissions granted by those roles.
  const { data: rolePermissions, error: permissionError } = await supabase
    .from("role_permissions")
    .select("permission_id")
    .in("organization_role_id", roleIds);

  if (permissionError || !rolePermissions?.length) {
    return false;
  }

  const permissionIds = rolePermissions.map(
    (assignment) => assignment.permission_id,
  );

  // Step 5: Check whether the requested permission exists.
  const { data: grantedPermission, error: grantedError } = await supabase
    .from("permissions")
    .select("id")
    .eq("permission_key", permissionKey)
    .in("id", permissionIds)
    .maybeSingle();

  if (grantedError || !grantedPermission) {
    return false;
  }

  return true;
}






