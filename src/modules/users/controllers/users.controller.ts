import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from '../services/users.service';
import {
  CreateUsersDto,
  UpdateUsersDto,
  GetUsersByIdDto,
  GetUsersDto,
  changePasswordDto,
} from '../dto/users.dto';
import { SaveTableConfigDto } from '../dto/save-table-config.dto';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  async getAll(@Query() queryParams: GetUsersDto) {
    try {
      return this.usersService.getAll(queryParams);
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('/findByEmail')
  async getByEmail(@Query() queryParams: { email: string }) {
    try {
      return this.usersService.getByEmail(queryParams.email);
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get(':id')
  async getById(@Param() params: GetUsersByIdDto) {
    try {
      return this.usersService.getById(params.id);
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post('table-config/:tableId')
  async saveTableConfig(
    @Param('tableId') tableId: string,
    @Body() dto: SaveTableConfigDto,
  ) {
    return this.usersService.saveTableConfig(
      tableId,
      dto.userId,
      dto.state,
      dto.viewType,
      dto.refreshInterval ?? null,
    );
  }

  @Get('table-config/:tableId')
  async getTableConfig(
    @Param('tableId') tableId: string,
    @Query('userId', ParseIntPipe) userId: number,
  ) {
    return this.usersService.getTableConfig(tableId, userId);
  }

  @Get('table-config/:tableId/view-type')
  async getTableViewType(
    @Param('tableId') tableId: string,
    @Query('userId', ParseIntPipe) userId: number,
  ) {
    return this.usersService.getTableViewType(tableId, userId);
  }

  @Get('table-config/:tableId/refresh-interval')
  async getTableRefreshInterval(
    @Param('tableId') tableId: string,
    @Query('userId', ParseIntPipe) userId: number,
  ) {
    return this.usersService.getTableRefreshInterval(tableId, userId);
  }

  @Get(':check/emailUnicity')
  async checkEmail(@Query('email') email: string) {
    try {
      const emailExists = await this.usersService.checkEmailUnicity(email);
      return { emailExists };
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
  @Put('password')
  async changePassword(@Body() body: changePasswordDto) {
    try {
      return this.usersService.changePassword(
        body.password,
        body.uuid,
        body.email,
      );
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get(':check/languages')
  async getAllLanguages() {
    try {
      const languages = await this.usersService.getLanguages();
      return languages;
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post()
  async create(@Body() body: CreateUsersDto) {
    try {
      return this.usersService.create(body);
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post('/createFirst')
  async createFirst(@Body() body: CreateUsersDto) {
    try {
      return this.usersService.createFirst(body);
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Put(':id')
  async update(@Param() params: GetUsersByIdDto, @Body() body: UpdateUsersDto) {
    try {
      return this.usersService.update(params.id, body);
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Delete(':id')
  async delete(@Param() params: GetUsersByIdDto) {
    try {
      return this.usersService.delete(params.id);
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post(':id/restore')
  async restore(@Param() params: GetUsersByIdDto) {
    try {
      return this.usersService.restore(params.id);
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get(':id/sessions')
  async getSessions(@Param() params: { id: string }) {
    return this.usersService.getSessions(params.id);
  }
}
