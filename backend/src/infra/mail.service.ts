import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Envío de correos transaccionales con la API HTTP de Brevo. */
@Injectable()
export class MailService {
  private log = new Logger(MailService.name);
  constructor(private config: ConfigService) {}

  get enabled() {
    return !!this.config.get('BREVO_API_KEY');
  }

  async send(to: string, subject: string, html: string): Promise<boolean> {
    if (!this.enabled) {
      this.log.warn(`BREVO_API_KEY no configurada; correo a ${to} no enviado`);
      return false;
    }
    try {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': this.config.get<string>('BREVO_API_KEY')!,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          sender: {
            email: this.config.get('MAIL_FROM')?.trim(),
            name: this.config.get('MAIL_FROM_NAME')?.trim() || 'Taskmaster',
          },
          to: [{ email: to }],
          subject,
          htmlContent: html,
        }),
      });
      if (!res.ok) {
        this.log.error(`Brevo respondió ${res.status}: ${await res.text()}`);
        return false;
      }
      return true;
    } catch (e) {
      this.log.error(`Error enviando correo: ${(e as Error).message}`);
      return false;
    }
  }

  /** Plantilla monocromática (alineada con DESIGN.md) para correos. */
  layout(title: string, body: string, cta?: { label: string; url: string }) {
    const button = cta
      ? `<a href="${cta.url}" style="display:inline-block;background:#000;color:#fff;text-decoration:none;padding:12px 22px;border-radius:40px;font-weight:700;font-size:12px;letter-spacing:.06em;text-transform:uppercase">${cta.label}</a>`
      : '';
    return `<!doctype html><html><body style="margin:0;background:#fff;font-family:Inter,Arial,sans-serif;color:#000;letter-spacing:.06em">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="background:#000;color:#fff;padding:24px;border-radius:8px 8px 0 0;font-weight:700;font-size:18px">TASKMASTER</td></tr>
<tr><td style="border:1px solid #d9d9d9;border-top:0;padding:32px 24px;border-radius:0 0 8px 8px">
<h1 style="font-size:24px;margin:0 0 16px">${title}</h1>
<div style="font-size:16px;line-height:1.5;color:#333">${body}</div>
<div style="margin-top:24px">${button}</div>
</td></tr></table></td></tr></table></body></html>`;
  }
}
