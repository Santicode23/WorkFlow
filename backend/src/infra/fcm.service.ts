import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { App, cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
  /** Canal Android de alta prioridad (bugs críticos, code review). */
  critical?: boolean;
}

/** Envío de notificaciones push con Firebase Cloud Messaging. */
@Injectable()
export class FcmService {
  private log = new Logger(FcmService.name);
  private app: App | null = null;

  constructor(config: ConfigService) {
    const raw = config.get<string>('FIREBASE_SERVICE_ACCOUNT_JSON');
    if (!raw) {
      this.log.warn('FIREBASE_SERVICE_ACCOUNT_JSON no configurada: push deshabilitado');
      return;
    }
    try {
      const creds = JSON.parse(raw.trim().replace(/^'|'$/g, ''));
      creds.private_key = String(creds.private_key).replace(/\\n/g, '\n');
      this.app = getApps().length ? getApp() : initializeApp({ credential: cert(creds) });
      this.log.log(`FCM listo (proyecto ${creds.project_id})`);
    } catch (e) {
      this.log.error(`No se pudo inicializar Firebase: ${(e as Error).message}`);
    }
  }

  get enabled() {
    return !!this.app;
  }

  /** Envía a varios tokens y devuelve los tokens inválidos para eliminarlos. */
  async send(tokens: string[], p: PushPayload): Promise<string[]> {
    if (!this.app || tokens.length === 0) return [];
    const res = await getMessaging(this.app).sendEachForMulticast({
      tokens,
      notification: { title: p.title, body: p.body },
      data: p.data ?? {},
      android: {
        priority: 'high',
        notification: {
          channelId: p.critical ? 'critical' : 'default',
          sound: 'default',
          clickAction: 'FLUTTER_NOTIFICATION_CLICK',
        },
      },
    });
    const invalid: string[] = [];
    res.responses.forEach((r, i) => {
      const code = r.error?.code ?? '';
      if (code.includes('registration-token-not-registered') || code.includes('invalid-argument')) {
        invalid.push(tokens[i]);
      } else if (r.error) {
        this.log.warn(`Push fallido: ${r.error.message}`);
      }
    });
    return invalid;
  }
}
