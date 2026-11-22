/// Configuración por `--dart-define` (ver README):
///   flutter run --dart-define=API_URL=https://mi-backend.onrender.com/api
/// Por defecto apunta al backend local visto desde el emulador de Android.
class AppConfig {
  static const apiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://10.0.2.2:4000/api');

  /// El servidor Socket.IO es el mismo host sin el sufijo /api.
  static String get socketUrl => apiUrl.replaceFirst(RegExp(r'/api/?$'), '');
}
