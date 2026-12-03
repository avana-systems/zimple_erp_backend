/** main.central_data_permission row — one action a role can be allowed. */
export interface ICentralDataPermission {
  permission_code: string;
  permission_module: string;
  permission_action: string;
  permission_description: string | null;
}
