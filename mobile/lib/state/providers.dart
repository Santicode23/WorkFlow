import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/api.dart';
import '../core/models.dart';

// ------------------------------------------------------------------ Sesión

class AuthState {
  final AppUser? user;
  final bool loading;
  const AuthState({this.user, this.loading = false});
}

class AuthController extends Notifier<AuthState> {
  @override
  AuthState build() => const AuthState(loading: true);

  /// Restaura la sesión guardada al abrir la app.
  Future<void> restore() async {
    if (await TokenStore.access == null && await TokenStore.refresh == null) {
      state = const AuthState();
      return;
    }
    try {
      final me = await Api.instance.get<Map<String, dynamic>>('/me');
      state = AuthState(user: AppUser.fromJson(me));
    } catch (_) {
      await TokenStore.clear();
      state = const AuthState();
    }
  }

  Future<void> login(String email, String password) async {
    final r = await Api.instance.post<Map<String, dynamic>>('/auth/login', {'email': email.trim(), 'password': password});
    await TokenStore.save(r['accessToken'], r['refreshToken']);
    state = AuthState(user: AppUser.fromJson(Map<String, dynamic>.from(r['user'])));
  }

  Future<void> logout({String? fcmToken}) async {
    try {
      if (fcmToken != null) await Api.instance.delete('/devices/${Uri.encodeComponent(fcmToken)}');
      final rt = await TokenStore.refresh;
      if (rt != null) await Api.instance.post('/auth/logout', {'refreshToken': rt});
    } catch (_) {}
    await TokenStore.clear();
    state = const AuthState();
  }

  void expire() => state = const AuthState();
}

final authProvider = NotifierProvider<AuthController, AuthState>(AuthController.new);

// ---------------------------------------------------------- Mis incidencias

/// Filtro de la pantalla principal: solo sprint activo o todas.
class SprintOnly extends Notifier<bool> {
  @override
  bool build() => true;
  void toggle() => state = !state;
}

final sprintOnlyProvider = NotifierProvider<SprintOnly, bool>(SprintOnly.new);

/// Tareas activas del desarrollador con cambios optimistas de estado.
class MyIssues extends AsyncNotifier<List<Issue>> {
  @override
  Future<List<Issue>> build() async {
    final activeSprint = ref.watch(sprintOnlyProvider);
    final data = await Api.instance.get<List<dynamic>>('/me/issues', query: {'includeDone': 'true', 'activeSprint': '$activeSprint'});
    return data.map((e) => Issue.fromJson(Map<String, dynamic>.from(e))).toList();
  }

  /// Cambia el estado: actualiza la UI al instante y revierte si falla.
  Future<void> move(Issue issue, IssueStatus to, {String? comment}) async {
    final prev = state.value ?? [];
    state = AsyncData([for (final i in prev) i.id == issue.id ? i.copyWith(status: to) : i]);
    try {
      await Api.instance.patch('/issues/${issue.id}/status', {'status': to.name, 'comment': ?comment});
      ref.invalidate(reviewsProvider);
      ref.invalidate(issueDetailProvider(issue.id));
    } catch (e) {
      state = AsyncData(prev);
      rethrow;
    }
  }
}

final myIssuesProvider = AsyncNotifierProvider<MyIssues, List<Issue>>(MyIssues.new);

final reviewsProvider = FutureProvider<List<Issue>>((ref) async {
  final data = await Api.instance.get<List<dynamic>>('/me/reviews');
  return data.map((e) => Issue.fromJson(Map<String, dynamic>.from(e))).toList();
});

final issueDetailProvider = FutureProvider.family<Issue, String>((ref, id) async {
  final j = await Api.instance.get<Map<String, dynamic>>('/issues/$id');
  return Issue.fromJson(j);
});

final commentsProvider = FutureProvider.family<List<Comment>, String>((ref, id) async {
  final data = await Api.instance.get<List<dynamic>>('/issues/$id/comments');
  return data.map((e) => Comment.fromJson(Map<String, dynamic>.from(e))).toList();
});

final issueWorklogsProvider = FutureProvider.family<List<WorkLog>, String>((ref, id) async {
  final data = await Api.instance.get<List<dynamic>>('/issues/$id/worklogs');
  return data.map((e) => WorkLog.fromJson(Map<String, dynamic>.from(e))).toList();
});

// ------------------------------------------------------------------- Horas

final worklogSummaryProvider = FutureProvider<WorkSummary>((ref) async {
  final j = await Api.instance.get<Map<String, dynamic>>('/me/worklogs', query: {'days': '14'});
  return WorkSummary.fromJson(j);
});

final timerProvider = FutureProvider<ActiveTimer?>((ref) async {
  final j = await Api.instance.get<dynamic>('/me/timer');
  if (j == null || j is! Map || j.isEmpty) return null;
  return ActiveTimer.fromJson(Map<String, dynamic>.from(j));
});

// --------------------------------------------------------- Notificaciones

class NotificationsData {
  final List<AppNotification> items;
  final int unread;
  NotificationsData(this.items, this.unread);
}

final notificationsProvider = FutureProvider<NotificationsData>((ref) async {
  final j = await Api.instance.get<Map<String, dynamic>>('/notifications');
  return NotificationsData(
    (j['items'] as List).map((e) => AppNotification.fromJson(Map<String, dynamic>.from(e))).toList(),
    j['unreadCount'] ?? 0,
  );
});

/// Refresca todo lo que puede haber cambiado por un evento en tiempo real.
void refreshWork(dynamic ref, {String? issueId}) {
  ref.invalidate(myIssuesProvider);
  ref.invalidate(reviewsProvider);
  if (issueId != null) {
    ref.invalidate(issueDetailProvider(issueId));
    ref.invalidate(commentsProvider(issueId));
  }
}
