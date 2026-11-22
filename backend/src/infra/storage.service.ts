import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Archivos adjuntos en Supabase Storage. El bucket es privado: el backend
 * sube los archivos y genera enlaces temporales (firmados) para verlos.
 */
@Injectable()
export class StorageService {
  private log = new Logger(StorageService.name);
  private client: SupabaseClient | null = null;
  private bucket: string;

  constructor(config: ConfigService) {
    const url = config.get<string>('SUPABASE_URL')?.trim();
    const key = config.get<string>('SUPABASE_SECRET_KEY')?.trim();
    this.bucket = config.get<string>('SUPABASE_STORAGE_BUCKET')?.trim() || 'adjuntos';
    if (url && key) {
      this.client = createClient(url, key, { auth: { persistSession: false } });
    } else {
      this.log.warn('Supabase Storage no configurado: los adjuntos estarán deshabilitados');
    }
  }

  private get storage() {
    if (!this.client) throw new ServiceUnavailableException('Almacenamiento no configurado');
    return this.client.storage.from(this.bucket);
  }

  async upload(path: string, data: Buffer, contentType: string) {
    const { error } = await this.storage.upload(path, data, { contentType, upsert: false });
    if (error) throw new ServiceUnavailableException(`No se pudo subir el archivo: ${error.message}`);
    return path;
  }

  async signedUrl(path: string, seconds = 3600, download?: string) {
    const { data, error } = await this.storage.createSignedUrl(path, seconds, download ? { download } : undefined);
    if (error) throw new ServiceUnavailableException(error.message);
    return data.signedUrl;
  }

  async remove(path: string) {
    await this.storage.remove([path]);
  }
}
