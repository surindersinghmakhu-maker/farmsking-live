import { Transform } from 'class-transformer';
import { IsArray, IsIn, IsOptional } from 'class-validator';
import { AdvisorType, Role } from '@prisma/client';
import { normalizeRoleAlias } from '../../../common/utils/auth-user.util';

/** The set of operational & client roles an Admin can toggle via checkboxes (Admin Panel staff roles use dedicated single-role flows). */
export const ASSIGNABLE_CHECKBOX_ROLES = [
  Role.CUSTOMER,
  Role.FARMER,
  Role.GARDENER,
  Role.SUPERVISOR,
  Role.LABOUR,
  Role.AGENT,
  Role.SELLER,
  Role.ADVISOR,
  Role.TRADER,
  Role.NURSERY_OWNER,
] as const;

export class UpdateActiveRolesDto {
  /** The full desired set of active roles for this user — anything currently active but missing here gets deactivated (not deleted); anything new gets granted. */
  @Transform(({ value }) => (Array.isArray(value) ? value.map(normalizeRoleAlias) : value))
  @IsArray()
  @IsIn(ASSIGNABLE_CHECKBOX_ROLES, { each: true })
  activeRoles: Role[];

  @IsOptional()
  @IsIn(['FARM', 'GARDEN'])
  advisorType?: AdvisorType | null;

  @IsOptional()
  @IsIn(ASSIGNABLE_CHECKBOX_ROLES)
  primaryRole?: Role;
}
