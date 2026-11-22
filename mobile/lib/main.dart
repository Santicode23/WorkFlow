import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'core/api.dart';
import 'core/push.dart';
import 'core/realtime.dart';
import 'core/theme.dart';
import 'state/providers.dart';
import 'ui/issue_screen.dart';
import 'ui/login_screen.dart';
import 'ui/other_screens.dart';
import 'ui/tasks_screen.dart';
import 'ui/widgets.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('es');
  await PushService.instance.init();
  runApp(const ProviderScope(child: TaskmasterApp()));
}

final _rootKey = GlobalKey<NavigatorState>();

class TaskmasterApp extends ConsumerStatefulWidget {
  const TaskmasterApp({super.key});
  @override
  ConsumerState<TaskmasterApp> createState() => _TaskmasterAppState();
}

class _TaskmasterAppState extends ConsumerState<TaskmasterApp> {
  late final GoRouter _router;
  final _authListenable = ValueNotifier<int>(0);

  @override
  void initState() {
    super.initState();
    _router = GoRouter(
      navigatorKey: _rootKey,
      initialLocation: '/tasks',
      refreshListenable: _authListenable,
      redirect: (context, state) {
        final auth = ref.read(authProvider);
        if (auth.loading) return state.matchedLocation == '/splash' ? null : '/splash';
        final loggedIn = auth.user != null;
        final atLogin = state.matchedLocation == '/login';
        if (!loggedIn) return atLogin ? null : '/login';
        if (atLogin || state.matchedLocation == '/splash') return '/tasks';
        return null;
      },
      routes: [
        GoRoute(path: '/splash', builder: (_, _) => const _Splash()),
        GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
        GoRoute(path: '/issue/:id', builder: (_, s) => IssueScreen(issueId: s.pathParameters['id']!)),
        StatefulShellRoute.indexedStack(
          builder: (_, _, shell) => _Shell(shell: shell),
          branches: [
            StatefulShellBranch(routes: [GoRoute(path: '/tasks', builder: (_, _) => const TasksScreen())]),
            StatefulShellBranch(routes: [GoRoute(path: '/reviews', builder: (_, _) => const ReviewsScreen())]),
            StatefulShellBranch(routes: [GoRoute(path: '/hours', builder: (_, _) => const HoursScreen())]),
            StatefulShellBranch(routes: [GoRoute(path: '/notifications', builder: (_, _) => const NotificationsScreen())]),
            StatefulShellBranch(routes: [GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen())]),
          ],
        ),
      ],
    );

    // Tocar un push abre el detalle de la incidencia (deep link)
    PushService.instance.onOpenIssue = (id) => _router.push('/issue/$id');
    PushService.instance.onForegroundMessage = (m) {
      ref.invalidate(notificationsProvider);
      refreshWork(ref, issueId: m.data['issueId'] as String?);
    };
    Realtime.instance.onIssueChanged = (id) => refreshWork(ref, issueId: id);
    Realtime.instance.onNotification = () => ref.invalidate(notificationsProvider);
    Api.instance.onSessionExpired = () => ref.read(authProvider.notifier).expire();

    ref.read(authProvider.notifier).restore();
  }

  @override
  Widget build(BuildContext context) {
    // Al iniciar/cerrar sesión: redirigir, registrar el dispositivo y conectar tiempo real
    ref.listen<AuthState>(authProvider, (prev, next) {
      _authListenable.value++;
      if (prev?.user?.id != next.user?.id) {
        if (next.user != null) {
          PushService.instance.registerDevice();
          Realtime.instance.connect();
          ref.invalidate(myIssuesProvider);
          ref.invalidate(reviewsProvider);
          ref.invalidate(notificationsProvider);
          ref.invalidate(timerProvider);
        } else {
          Realtime.instance.disconnect();
        }
      }
    });
    return MaterialApp.router(
      title: 'Taskmaster',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      routerConfig: _router,
    );
  }
}

class _Splash extends StatelessWidget {
  const _Splash();
  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: Palette.black,
        body: Center(child: Text('TASKMASTER', style: foggy(56, color: Palette.white))),
      );
}

/// Navegación inferior (5 destinos, banda negra).
class _Shell extends ConsumerWidget {
  final StatefulNavigationShell shell;
  const _Shell({required this.shell});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final unread = ref.watch(notificationsProvider).value?.unread ?? 0;
    final reviews = ref.watch(reviewsProvider).value?.length ?? 0;
    Widget badge(Widget icon, int n) => n == 0
        ? icon
        : Badge(
            backgroundColor: Palette.white,
            textColor: Palette.black,
            label: Text('$n', style: favorit(10, weight: FontWeight.w700).copyWith(letterSpacing: 0)),
            child: icon,
          );
    return Scaffold(
      body: shell,
      bottomNavigationBar: NavigationBar(
        selectedIndex: shell.currentIndex,
        onDestinationSelected: (i) {
          haptic();
          shell.goBranch(i, initialLocation: i == shell.currentIndex);
        },
        destinations: [
          const NavigationDestination(icon: Icon(Icons.view_agenda_outlined), selectedIcon: Icon(Icons.view_agenda), label: 'Tareas'),
          NavigationDestination(icon: badge(const Icon(Icons.visibility_outlined), reviews), selectedIcon: const Icon(Icons.visibility), label: 'Revisar'),
          const NavigationDestination(icon: Icon(Icons.timer_outlined), selectedIcon: Icon(Icons.timer), label: 'Horas'),
          NavigationDestination(icon: badge(const Icon(Icons.notifications_none), unread), selectedIcon: const Icon(Icons.notifications), label: 'Avisos'),
          const NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Perfil'),
        ],
      ),
    );
  }
}
