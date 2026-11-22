import 'package:socket_io_client/socket_io_client.dart' as io;
import 'api.dart';
import 'config.dart';

/// Conexión Socket.IO: mantiene la app sincronizada en tiempo real
/// (cambios hechos desde la web, por compañeros o por automatizaciones).
class Realtime {
  Realtime._();
  static final Realtime instance = Realtime._();

  io.Socket? _socket;
  final _joined = <String>{};

  void Function(String issueId)? onIssueChanged;
  void Function()? onNotification;

  Future<void> connect() async {
    disconnect();
    final token = await TokenStore.access;
    if (token == null) return;
    final s = io.io(
      AppConfig.socketUrl,
      io.OptionBuilder().setTransports(['websocket']).setAuth({'token': token}).enableReconnection().disableAutoConnect().build(),
    );
    s.onConnect((_) {
      for (final p in _joined) {
        s.emit('project:join', p);
      }
    });
    s.on('issue.changed', (d) => onIssueChanged?.call((d as Map)['issueId'] as String));
    s.on('notification.new', (_) => onNotification?.call());
    s.connect();
    _socket = s;
  }

  /// Se une a los rooms de los proyectos donde tiene tareas.
  void joinProjects(Iterable<String> projectIds) {
    for (final p in projectIds) {
      if (_joined.add(p)) _socket?.emit('project:join', p);
    }
  }

  void disconnect() {
    _socket?.dispose();
    _socket = null;
    _joined.clear();
  }
}
