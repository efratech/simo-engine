import { Controller, Get, Query, Res } from '@nestjs/common';
import { ConnectionsOAuthService } from '../services/connections-ouath.service';
import express from 'express';

@Controller('connections/oauth2')
export class ConnectionsOAuthController {
  constructor(
    private readonly connectionsOAuthService: ConnectionsOAuthService,
  ) {}

  @Get('redirect')
  async redirect(@Query('uuid') uuid: string) {
    const url = await this.connectionsOAuthService.getOAuthRedirect(uuid);

    return { url };
  }

  @Get('callback')
  async callback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Res() res: express.Response,
  ) {
    const html = await this.connectionsOAuthService.handleCallback(code, state);
    res.setHeader('Content-Type', 'text/html');
    return res.send(html);
  }
}
