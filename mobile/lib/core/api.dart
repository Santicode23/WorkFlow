import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'config.dart';

/// Tokens JWT guardados en almacenamiento seguro (Keystore de Android).
class TokenStore {
  static const _s = FlutterSecureStorage();
  static Future<String?> get access => _s.read(key: 'access');
  static Future<String?> get refresh => _s.read(key: 'refresh');
  static Future<void> save(String access, String refresh) async {
    await _s.write(key: 'access', value: access);
    await _s.write(key: 'refresh', value: refresh);
  }

  static Future<void> clear() => _s.deleteAll();
}

/// Cliente HTTP con refresco automático del access token.
class Api {
  Api._();
  static final Api instance = Api._();

  void Function()? onSessionExpired;

  late final Dio dio = Dio(BaseOptions(
    baseUrl: AppConfig.apiUrl,
    connectTimeout: const Duration(seconds: 20),
    receiveTimeout: const Duration(seconds: 30),
  ))
    ..interceptors.add(InterceptorsWrapper(
      onRequest: (o, h) async {
        final t = await TokenStore.access;
        if (t != null) o.headers['Authorization'] = 'Bearer $t';
        h.next(o);
      },
      onError: (e, h) async {
        final req = e.requestOptions;
        if (e.response?.statusCode == 401 && req.extra['retried'] != true && !req.path.contains('/auth/')) {
          final ok = await _refresh();
          if (ok) {
            req.extra['retried'] = true;
            req.headers['Authorization'] = 'Bearer ${await TokenStore.access}';
            try {
              return h.resolve(await dio.fetch(req));
            } catch (err) {
              return h.next(err is DioException ? err : e);
            }
          }
          onSessionExpired?.call();
        }
        h.next(e);
      },
    ));

  Future<bool>? _refreshing;
  Future<bool> _refresh() => _refreshing ??= () async {
        try {
          final rt = await TokenStore.refresh;
          if (rt == null) return false;
          final r = await Dio(BaseOptions(baseUrl: AppConfig.apiUrl)).post('/auth/refresh', data: {'refreshToken': rt});
          await TokenStore.save(r.data['accessToken'], r.data['refreshToken']);
          return true;
        } catch (_) {
          await TokenStore.clear();
          return false;
        } finally {
          Future.microtask(() => _refreshing = null);
        }
      }();

  Future<T> get<T>(String path, {Map<String, dynamic>? query}) async => (await dio.get(path, queryParameters: query)).data as T;
  Future<T> post<T>(String path, [Object? body]) async => (await dio.post(path, data: body)).data as T;
  Future<T> patch<T>(String path, [Object? body]) async => (await dio.patch(path, data: body)).data as T;
  Future<T> delete<T>(String path) async => (await dio.delete(path)).data as T;
}

/// Mensaje legible a partir de un error de red o del backend.
String errorText(Object e) {
  if (e is DioException) {
    if (e.type == DioExceptionType.connectionError || e.type == DioExceptionType.connectionTimeout) {
      return 'Sin conexión con el servidor. Revisa tu red.';
    }
    final m = e.response?.data is Map ? e.response?.data['message'] : null;
    if (m is List && m.isNotEmpty) return m.first.toString();
    if (m is String) return m;
  }
  return 'Algo salió mal. Intenta de nuevo.';
}
