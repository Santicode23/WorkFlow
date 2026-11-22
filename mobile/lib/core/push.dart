import 'dart:convert';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'api.dart';

/// Handler de mensajes con la app en segundo plano / cerrada.
/// Android muestra la notificación solo (viene con bloque `notification`).
@pragma('vm:entry-point')
Future<void> firebaseBackgroundHandler(RemoteMessage message) async {
  await Firebase.initializeApp();
}

/// Notificaciones push (FCM) + notificaciones locales para primer plano.
class PushService {
  PushService._();
  static final PushService instance = PushService._();

  final _local = FlutterLocalNotificationsPlugin();
  String? token;

  /// Al tocar una notificación se abre el detalle de la incidencia.
  void Function(String issueId)? onOpenIssue;

  /// Se llama cuando llega un push con la app abierta (para refrescar datos).
  void Function(RemoteMessage)? onForegroundMessage;

  static const _critical = AndroidNotificationChannel(
    'critical',
    'Alertas críticas',
    description: 'Bugs críticos asignados y revisiones de código solicitadas',
    importance: Importance.max,
    playSound: true,
    enableVibration: true,
  );
  static const _default = AndroidNotificationChannel(
    'default',
    'General',
    description: 'Asignaciones, menciones y recordatorios',
    importance: Importance.high,
  );

  Future<void> init() async {
    try {
      await Firebase.initializeApp();
    } catch (e) {
      debugPrint('Firebase no disponible: $e');
      return;
    }
    FirebaseMessaging.onBackgroundMessage(firebaseBackgroundHandler);

    final android = _local.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    await android?.createNotificationChannel(_critical);
    await android?.createNotificationChannel(_default);

    await _local.initialize(
      settings: const InitializationSettings(android: AndroidInitializationSettings('@mipmap/ic_launcher')),
      onDidReceiveNotificationResponse: (r) {
        final payload = r.payload;
        if (payload == null) return;
        final id = (jsonDecode(payload) as Map)['issueId'] as String?;
        if (id != null) onOpenIssue?.call(id);
      },
    );

    // Primer plano: FCM no muestra la notificación, la mostramos nosotros
    FirebaseMessaging.onMessage.listen((m) {
      final n = m.notification;
      if (n != null) {
        final critical = m.data['type'] == 'CRITICAL_BUG_ASSIGNED' || m.data['type'] == 'REVIEW_REQUESTED';
        final ch = critical ? _critical : _default;
        _local.show(
          id: m.hashCode,
          title: n.title,
          body: n.body,
          notificationDetails: NotificationDetails(
            android: AndroidNotificationDetails(
              ch.id,
              ch.name,
              channelDescription: ch.description,
              importance: ch.importance,
              priority: critical ? Priority.max : Priority.high,
              color: const Color(0xFF000000),
              styleInformation: BigTextStyleInformation(n.body ?? ''),
            ),
          ),
          payload: jsonEncode(m.data),
        );
      }
      onForegroundMessage?.call(m);
    });

    // Tocar el push con la app en segundo plano
    FirebaseMessaging.onMessageOpenedApp.listen(_openFrom);
    // Tocar el push con la app cerrada
    final initial = await FirebaseMessaging.instance.getInitialMessage();
    if (initial != null) Future.delayed(const Duration(milliseconds: 800), () => _openFrom(initial));
  }

  void _openFrom(RemoteMessage m) {
    final id = m.data['issueId'] as String?;
    if (id != null) onOpenIssue?.call(id);
  }

  /// Pide permiso (Android 13+) y registra el token en el backend.
  Future<void> registerDevice() async {
    try {
      final fm = FirebaseMessaging.instance;
      await fm.requestPermission(alert: true, badge: true, sound: true);
      token = await fm.getToken();
      if (token != null) await Api.instance.post('/devices', {'token': token, 'platform': 'android'});
      fm.onTokenRefresh.listen((t) {
        token = t;
        Api.instance.post('/devices', {'token': t, 'platform': 'android'});
      });
    } catch (e) {
      debugPrint('No se pudo registrar el dispositivo: $e');
    }
  }
}
