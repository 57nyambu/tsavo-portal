import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, Req, Res, StreamableFile, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { RequireAdminGuard } from '../auth/auth.guards.js';
import type { ClientRequest } from '../common/client-ip.js';
import { AdminService } from './admin.service.js';

const reference = (value: string) => value.toUpperCase();

/** Everything under /api/admin requires a signed-in administrator. */
@Controller('admin')
@UseGuards(RequireAdminGuard)
@SkipThrottle()
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  @Get('applications')
  list(@Query() query: Record<string, unknown>) {
    return this.admin.list(query);
  }

  // Declared before `applications/:reference` so "export.csv" is not read as a reference.
  @Get('applications/export.csv')
  async exportCsv(@Query() query: Record<string, unknown>, @Req() req: ClientRequest, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const stamp = new Date().toISOString().slice(0, 10);
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="ignite-applications-${stamp}.csv"`, 'Cache-Control': 'private, no-store' });
    return this.admin.exportCsv(query, req.user!, req.clientIp ?? '');
  }

  @Get('applications/:reference')
  detail(@Param('reference') ref: string, @Req() req: ClientRequest) {
    return this.admin.detail(reference(ref), req.user!, req.clientIp ?? '');
  }

  @Get('applications/:reference/documents/:documentId')
  document(
    @Param('reference') ref: string,
    @Param('documentId') documentId: string,
    @Query('download') download: string | undefined,
    @Req() req: ClientRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.admin.streamDocument(reference(ref), documentId, download === '1', res, req.user!, req.clientIp ?? '');
  }

  @Post('applications/:reference/status')
  @HttpCode(200)
  changeStatus(@Param('reference') ref: string, @Body() body: unknown, @Req() req: ClientRequest) {
    return this.admin.changeStatus(reference(ref), body, req.user!, req.clientIp ?? '');
  }

  @Post('applications/:reference/notes')
  addNote(@Param('reference') ref: string, @Body() body: unknown, @Req() req: ClientRequest) {
    return this.admin.addNote(reference(ref), body, req.user!, req.clientIp ?? '');
  }

  @Put('applications/:reference/score')
  setScore(@Param('reference') ref: string, @Body() body: unknown, @Req() req: ClientRequest) {
    return this.admin.setScore(reference(ref), body, req.user!, req.clientIp ?? '');
  }

  @Get('users')
  users(@Query() query: Record<string, unknown>) {
    return this.admin.listUsers(query);
  }

  @Post('users/:id/disable')
  @HttpCode(200)
  disable(@Param('id') id: string, @Req() req: ClientRequest) {
    return this.admin.setUserDisabled(id, true, req.user!, req.clientIp ?? '');
  }

  @Post('users/:id/enable')
  @HttpCode(200)
  enable(@Param('id') id: string, @Req() req: ClientRequest) {
    return this.admin.setUserDisabled(id, false, req.user!, req.clientIp ?? '');
  }
}
