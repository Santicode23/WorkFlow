import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api.dart';
import '../core/models.dart';
import '../core/theme.dart';
import '../state/providers.dart';
import 'widgets.dart';

/// Banda fija con el cronómetro activo (persiste aunque se cierre la app,
/// porque vive en el backend).
class TimerBanner extends ConsumerWidget {
  const TimerBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(timerProvider).value;
    if (t == null) return const SizedBox.shrink();
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 16, 16, 0),
      padding: const EdgeInsets.fromLTRB(16, 10, 8, 10),
      decoration: BoxDecoration(color: Palette.charcoal, borderRadius: BorderRadius.circular(Radii.card)),
      child: Row(children: [
        const Icon(Icons.timer_outlined, color: Palette.white),
        const SizedBox(width: 12),
        Expanded(
          child: InkWell(
            onTap: () => context.push('/issue/${t.issueId}'),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${t.issueKey} · ${t.issueTitle}', style: favorit(12, color: Palette.concrete), maxLines: 1, overflow: TextOverflow.ellipsis),
              LiveClock(t.startedAt, style: favorit(20, weight: FontWeight.w700, color: Palette.white)),
            ]),
          ),
        ),
        FilledButton(
          style: FilledButton.styleFrom(backgroundColor: Palette.white, foregroundColor: Palette.black),
          onPressed: () => stopTimer(context, ref),
          child: const Text('DETENER'),
        ),
      ]),
    );
  }
}

Future<void> stopTimer(BuildContext context, WidgetRef ref) async {
  try {
    final r = await Api.instance.post<Map<String, dynamic>>('/me/timer/stop', {});
    ref.invalidate(timerProvider);
    ref.invalidate(worklogSummaryProvider);
    ref.invalidate(myIssuesProvider);
    final log = r['log'];
    if (context.mounted && log != null) showSnack(context, 'Registradas ${fmtMinutes(log['minutes'])}');
  } catch (e) {
    if (context.mounted) showSnack(context, errorText(e));
  }
}
