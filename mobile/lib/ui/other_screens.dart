import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import '../core/api.dart';
import '../core/models.dart';
import '../core/push.dart';
import '../core/realtime.dart';
import '../core/theme.dart';
import '../state/providers.dart';
import 'issue_tile.dart';
import 'timer_banner.dart';
import 'widgets.dart';

// =========================================================== Para revisar

/// Incidencias en Code Review donde soy el revisor.
class ReviewsScreen extends ConsumerWidget {
  const ReviewsScreen({super.key});

  Future<void> _approve(BuildContext context, WidgetRef ref, Issue i) async {
    haptic();
    try {
      await Api.instance.patch('/issues/${i.id}/status', {'status': 'DONE'});
      refreshWork(ref, issueId: i.id);
      if (context.mounted) showSnack(context, '${i.key} aprobada ✓');
    } catch (e) {
      if (context.mounted) showSnack(context, errorText(e));
    }
  }

  Future<void> _requestChanges(BuildContext context, WidgetRef ref, Issue i) async {
    final c = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Palette.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.card)),
        title: Text('Solicitar cambios', style: favorit(20, weight: FontWeight.w700)),
        content: TextField(
          controller: c,
          autofocus: true,
          maxLines: 4,
          decoration: const InputDecoration(hintText: '¿Qué hay que corregir?'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('CANCELAR')),
          FilledButton(onPressed: () => Navigator.pop(ctx, c.text.trim().isNotEmpty), child: const Text('ENVIAR')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await Api.instance.patch('/issues/${i.id}/status', {'status': 'DOING', 'comment': c.text.trim()});
      refreshWork(ref, issueId: i.id);
      if (context.mounted) showSnack(context, 'Se notificó a ${i.assignee?.firstName ?? 'el responsable'}');
    } catch (e) {
      if (context.mounted) showSnack(context, errorText(e));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(reviewsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Para revisar')),
      body: RefreshIndicator(
        color: Palette.black,
        onRefresh: () async => ref.invalidate(reviewsProvider),
        child: async.when(
          loading: () => const SkeletonList(),
          error: (e, _) => ErrorView(message: errorText(e), onRetry: () => ref.invalidate(reviewsProvider)),
          data: (list) => list.isEmpty
              ? ListView(children: const [
                  SizedBox(height: 80),
                  EmptyView(icon: Icons.visibility_outlined, title: 'Sin revisiones pendientes', message: 'Cuando un compañero pida tu code review, te llegará una notificación push.'),
                ])
              : ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: list.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 14),
                  itemBuilder: (_, idx) {
                    final i = list[idx];
                    final hours = DateTime.now().difference(i.statusChangedAt).inHours;
                    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      IssueTile(issue: i, onTap: () => context.push('/issue/${i.id}')),
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Row(children: [
                          Avatar(i.assignee, size: 22),
                          const SizedBox(width: 6),
                          Expanded(
                            child: Text('${i.assignee?.firstName ?? '—'} · hace ${hours < 1 ? 'menos de 1' : hours} h',
                                style: favorit(12, color: hours >= 24 ? Palette.black : Palette.slate, weight: hours >= 24 ? FontWeight.w700 : FontWeight.w400)),
                          ),
                          OutlinedButton(onPressed: () => _requestChanges(context, ref, i), child: const Text('CAMBIOS')),
                          const SizedBox(width: 8),
                          FilledButton(onPressed: () => _approve(context, ref, i), child: const Text('APROBAR')),
                        ]),
                      ),
                    ]);
                  },
                ),
        ),
      ),
    );
  }
}

// ================================================================== Horas

class HoursScreen extends ConsumerWidget {
  const HoursScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(worklogSummaryProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Mis horas')),
      body: RefreshIndicator(
        color: Palette.black,
        onRefresh: () async {
          ref.invalidate(worklogSummaryProvider);
          ref.invalidate(timerProvider);
        },
        child: async.when(
          loading: () => const SkeletonList(count: 3, height: 140),
          error: (e, _) => ErrorView(message: errorText(e), onRetry: () => ref.invalidate(worklogSummaryProvider)),
          data: (s) {
            final days = s.byDay.entries.toList();
            final maxH = days.fold<double>(1, (m, e) => e.value / 60 > m ? e.value / 60 : m);
            return ListView(
              padding: const EdgeInsets.fromLTRB(0, 0, 0, 32),
              children: [
                const TimerBanner(),
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                  child: Row(children: [
                    Expanded(child: _Kpi(label: 'Hoy', value: fmtMinutes(s.todayMinutes), dark: true)),
                    const SizedBox(width: 10),
                    Expanded(child: _Kpi(label: 'Esta semana', value: fmtMinutes(s.weekMinutes))),
                  ]),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 20, 16, 0),
                  child: Container(
                    padding: const EdgeInsets.fromLTRB(12, 16, 12, 8),
                    decoration: BoxDecoration(border: Border.all(color: Palette.concrete), borderRadius: BorderRadius.circular(Radii.card)),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Padding(padding: const EdgeInsets.only(left: 4, bottom: 12), child: Text('ÚLTIMOS 7 DÍAS', style: favorit(12, weight: FontWeight.w700))),
                      SizedBox(
                        height: 160,
                        child: BarChart(BarChartData(
                          maxY: (maxH.ceilToDouble()).clamp(1, 24),
                          gridData: FlGridData(show: true, drawVerticalLine: false, getDrawingHorizontalLine: (_) => const FlLine(color: Palette.ash, strokeWidth: 1)),
                          borderData: FlBorderData(show: false),
                          titlesData: FlTitlesData(
                            topTitles: const AxisTitles(),
                            rightTitles: const AxisTitles(),
                            leftTitles: AxisTitles(
                              sideTitles: SideTitles(showTitles: true, reservedSize: 28, getTitlesWidget: (v, _) => Text('${v.toInt()}h', style: favorit(10, color: Palette.slate))),
                            ),
                            bottomTitles: AxisTitles(
                              sideTitles: SideTitles(
                                showTitles: true,
                                getTitlesWidget: (v, _) {
                                  final d = DateTime.parse(days[v.toInt()].key);
                                  return Padding(padding: const EdgeInsets.only(top: 6), child: Text(DateFormat('E', 'es').format(d).substring(0, 2).toUpperCase(), style: favorit(10, weight: FontWeight.w700)));
                                },
                              ),
                            ),
                          ),
                          barTouchData: BarTouchData(
                            touchTooltipData: BarTouchTooltipData(
                              getTooltipColor: (_) => Palette.black,
                              getTooltipItem: (g, _, r, _) => BarTooltipItem(fmtMinutes((r.toY * 60).round()), favorit(12, weight: FontWeight.w700, color: Palette.white)),
                            ),
                          ),
                          barGroups: [
                            for (var i = 0; i < days.length; i++)
                              BarChartGroupData(x: i, barRods: [
                                BarChartRodData(
                                  toY: days[i].value / 60,
                                  width: 22,
                                  color: i == days.length - 1 ? Palette.black : Palette.slate,
                                  borderRadius: const BorderRadius.vertical(top: Radius.circular(4)),
                                ),
                              ]),
                          ],
                        )),
                      ),
                    ]),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 24, 20, 8),
                  child: Text('REGISTROS RECIENTES', style: favorit(12, weight: FontWeight.w700)),
                ),
                if (s.logs.isEmpty)
                  const EmptyView(icon: Icons.timer_outlined, title: 'Sin registros', message: 'Usa el cronómetro o “Registrar” en el detalle de una tarea.')
                else
                  for (final l in s.logs)
                    Dismissible(
                      key: ValueKey(l.id),
                      direction: DismissDirection.endToStart,
                      background: Container(
                        color: Palette.black,
                        alignment: Alignment.centerRight,
                        padding: const EdgeInsets.only(right: 24),
                        child: const Icon(Icons.delete_outline, color: Palette.white),
                      ),
                      confirmDismiss: (_) async {
                        try {
                          await Api.instance.delete('/worklogs/${l.id}');
                          ref.invalidate(worklogSummaryProvider);
                          if (context.mounted) showSnack(context, 'Registro eliminado');
                          return true;
                        } catch (e) {
                          if (context.mounted) showSnack(context, errorText(e));
                          return false;
                        }
                      },
                      child: ListTile(
                        onTap: l.issueId != null ? () => context.push('/issue/${l.issueId}') : null,
                        leading: Container(
                          width: 56,
                          alignment: Alignment.center,
                          child: Text(fmtMinutes(l.minutes), textAlign: TextAlign.center, style: favorit(12, weight: FontWeight.w700)),
                        ),
                        title: Text('${l.issueKey ?? ''} · ${l.issueTitle ?? ''}', style: favorit(14), maxLines: 1, overflow: TextOverflow.ellipsis),
                        subtitle: Text('${DateFormat("EEE d MMM", 'es').format(l.date)}${l.note != null ? ' · ${l.note}' : ''}', style: favorit(12, color: Palette.slate), maxLines: 1, overflow: TextOverflow.ellipsis),
                      ),
                    ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _Kpi extends StatelessWidget {
  final String label;
  final String value;
  final bool dark;
  const _Kpi({required this.label, required this.value, this.dark = false});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: dark ? Palette.black : Palette.white,
          border: Border.all(color: dark ? Palette.black : Palette.concrete),
          borderRadius: BorderRadius.circular(Radii.card),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(label.toUpperCase(), style: favorit(11, weight: FontWeight.w700, color: dark ? Palette.stone : Palette.slate)),
          const SizedBox(height: 6),
          Text(value, style: favorit(22, weight: FontWeight.w700, color: dark ? Palette.white : Palette.black)),
        ]),
      );
}

// ========================================================= Notificaciones

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(notificationsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Notificaciones'), actions: [
        if ((async.value?.unread ?? 0) > 0)
          TextButton(
            onPressed: () async {
              await Api.instance.post('/notifications/read-all');
              ref.invalidate(notificationsProvider);
            },
            child: const Text('MARCAR TODAS'),
          ),
      ]),
      body: RefreshIndicator(
        color: Palette.black,
        onRefresh: () async => ref.invalidate(notificationsProvider),
        child: async.when(
          loading: () => const SkeletonList(height: 72),
          error: (e, _) => ErrorView(message: errorText(e), onRetry: () => ref.invalidate(notificationsProvider)),
          data: (d) => d.items.isEmpty
              ? ListView(children: const [SizedBox(height: 80), EmptyView(icon: Icons.notifications_none, title: 'Todo al día')])
              : ListView.separated(
                  itemCount: d.items.length,
                  separatorBuilder: (_, _) => const Divider(),
                  itemBuilder: (_, i) {
                    final n = d.items[i];
                    return ListTile(
                      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                      tileColor: n.read ? null : const Color(0xFFF7F7F7),
                      leading: Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: n.important ? Palette.black : Palette.white,
                          border: Border.all(color: Palette.black),
                        ),
                        child: Icon(
                          switch (n.type) {
                            'CRITICAL_BUG_ASSIGNED' => Icons.local_fire_department,
                            'REVIEW_REQUESTED' => Icons.visibility_outlined,
                            'MENTION' => Icons.alternate_email,
                            'DUE_SOON' => Icons.event,
                            'CHANGES_REQUESTED' => Icons.undo,
                            _ => Icons.notifications_none,
                          },
                          size: 20,
                          color: n.important ? Palette.white : Palette.black,
                        ),
                      ),
                      title: Text(n.title, style: favorit(14, weight: n.read ? FontWeight.w400 : FontWeight.w700)),
                      subtitle: Text('${n.body}\n${DateFormat('d MMM, HH:mm', 'es').format(n.createdAt)}', style: favorit(12, color: Palette.slate), maxLines: 3),
                      isThreeLine: true,
                      trailing: n.read ? null : Container(width: 10, height: 10, decoration: const BoxDecoration(color: Palette.black, shape: BoxShape.circle)),
                      onTap: () async {
                        if (!n.read) Api.instance.patch('/notifications/${n.id}/read').then((_) => ref.invalidate(notificationsProvider));
                        if (n.issueId != null) context.push('/issue/${n.issueId}');
                      },
                    );
                  },
                ),
        ),
      ),
    );
  }
}

// ================================================================= Perfil

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authProvider).user;
    return Scaffold(
      appBar: AppBar(title: const Text('Perfil')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(color: Palette.black, borderRadius: BorderRadius.circular(Radii.card)),
          child: Row(children: [
            Avatar(user, size: 64, inverted: true),
            const SizedBox(width: 16),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(user?.name ?? '', style: favorit(20, weight: FontWeight.w700, color: Palette.white)),
                Text(user?.email ?? '', style: favorit(13, color: Palette.concrete)),
              ]),
            ),
          ]),
        ),
        const SizedBox(height: 20),
        ListTile(
          leading: const Icon(Icons.notifications_active_outlined),
          title: Text('Notificaciones push', style: favorit(14)),
          subtitle: Text(PushService.instance.token != null ? 'Activas en este dispositivo' : 'No disponibles', style: favorit(12, color: Palette.slate)),
        ),
        ListTile(
          leading: const Icon(Icons.info_outline),
          title: Text('Taskmaster móvil', style: favorit(14)),
          subtitle: Text('Módulo del desarrollador · v1.0.0', style: favorit(12, color: Palette.slate)),
        ),
        const SizedBox(height: 24),
        OutlinedButton.icon(
          icon: const Icon(Icons.logout),
          label: const Text('CERRAR SESIÓN'),
          onPressed: () async {
            Realtime.instance.disconnect();
            await ref.read(authProvider.notifier).logout(fcmToken: PushService.instance.token);
          },
        ),
      ]),
    );
  }
}
