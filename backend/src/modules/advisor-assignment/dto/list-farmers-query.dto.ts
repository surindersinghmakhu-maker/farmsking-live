import { IsIn, IsOptional } from 'class-validator';

export class ListFarmersQueryDto {
  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE', 'EXPIRED', 'PENDING', 'ALL'])
  status?: 'ACTIVE' | 'INACTIVE' | 'EXPIRED' | 'PENDING' | 'ALL';
}
