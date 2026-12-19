import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/types/auth-user.type';
import { SaleBillsService } from './sale-bills.service';
import { CreateSaleBillDto } from './dto/create-sale-bill.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: false, transform: true }))
@Roles(
  Role.FARMER,
  Role.TRADER,
  Role.SELLER,
  Role.ADMIN,
  Role.SUPER_ADMIN,
  Role.SUPERVISOR,
)
@Controller('sale-bills')
export class SaleBillsController {
  constructor(private readonly saleBillsService: SaleBillsService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateSaleBillDto) {
    return this.saleBillsService.create(user, dto);
  }

  @Get()
  findAllMine(
    @CurrentUser() user: AuthUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.saleBillsService.listMine(user, page, limit);
  }

  @Get('count/mine')
  countMine(@CurrentUser() user: AuthUser) {
    return this.saleBillsService.countMine(user);
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.saleBillsService.findOneOrThrow(user, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: CreateSaleBillDto) {
    return this.saleBillsService.update(user, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.saleBillsService.remove(user, id);
  }
}
